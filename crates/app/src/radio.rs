//! Bluetooth LE as Windows has it.

use crate::{
    bluetooth::{Device, Found, Heard, Patience, Wire},
    system::{ask_owner, open_address},
};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex, PoisonError, mpsc},
    time::Duration,
};
use windows::{
    Devices::{
        Bluetooth::{
            Advertisement::{
                BluetoothLEAdvertisementReceivedEventArgs, BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementWatcherStoppedEventArgs,
                BluetoothLEScanningMode,
            },
            BluetoothAdapter, BluetoothAddressType, BluetoothCacheMode, BluetoothConnectionStatus, BluetoothError, BluetoothLEDevice,
            GenericAttributeProfile::{
                GattCharacteristic, GattCharacteristicProperties, GattClientCharacteristicConfigurationDescriptorValue, GattCommunicationStatus,
                GattDeviceService, GattValueChangedEventArgs, GattWriteOption,
            },
        },
        Enumeration::{DeviceInformationCustomPairing, DevicePairingKinds, DevicePairingRequestedEventArgs, DevicePairingResultStatus},
        Radios::RadioState,
    },
    Foundation::TypedEventHandler,
    Storage::Streams::{DataReader, DataWriter, IBuffer},
    core::{GUID, RuntimeType},
};
use windows_future::IAsyncOperation;

const fn short(number: u32) -> GUID {
    GUID::from_values(number, 0, 0x1000, [0x80, 0, 0, 0x80, 0x5f, 0x9b, 0x34, 0xfb])
}

struct Port {
    service: GUID,
    answers: GUID,
    commands: GUID,
}
/// Where adapters take commands and give answers. Bluetooth LE has no standard for this, so there are several.
const PORTS: [Port; 6] = [
    Port { service: short(0xfff0), answers: short(0xfff1), commands: short(0xfff2) },
    Port { service: short(0x18f0), answers: short(0x2af0), commands: short(0x2af1) },
    Port { service: short(0xffe0), answers: short(0xffe1), commands: short(0xffe1) },
    Port { service: short(0xfee0), answers: short(0xfee1), commands: short(0xfee1) },
    Port {
        service: GUID::from_u128(0xe7810a71_73ae_499d_8c15_faa9aef0c3f2),
        answers: GUID::from_u128(0xbef8d6c9_9c21_4c9e_b632_bd58c1009f9f),
        commands: GUID::from_u128(0xbef8d6c9_9c21_4c9e_b632_bd58c1009f9f),
    },
    Port {
        service: GUID::from_u128(0x6e400001_b5a3_f393_e0a9_e50e24dcca9e),
        answers: GUID::from_u128(0x6e400003_b5a3_f393_e0a9_e50e24dcca9e),
        commands: GUID::from_u128(0x6e400002_b5a3_f393_e0a9_e50e24dcca9e),
    },
];

/// Where a device was found.
type Address = (u64, BluetoothAddressType);

pub struct Radio {
    seen: Arc<Mutex<HashMap<String, Address>>>,
}

/// Looks around until it is dropped.
pub struct Looking(BluetoothLEAdvertisementWatcher);
impl Drop for Looking {
    fn drop(&mut self) {
        let _ = self.0.Stop();
    }
}

type Heed = Arc<dyn Fn(Heard) + Send + Sync>;

impl Radio {
    pub fn new() -> Self {
        Self { seen: Arc::default() }
    }

    /// Whether this computer has Bluetooth and it is switched on.
    pub fn is_on(&self) -> bool {
        let state = || -> windows::core::Result<bool> {
            let adapter = BluetoothAdapter::GetDefaultAsync()?.join()?;
            Ok(adapter.IsLowEnergySupported()? && adapter.GetRadioAsync()?.join()?.State()? == RadioState::On)
        };
        state().unwrap_or(false)
    }

    pub fn search(&self, tell: Box<dyn Fn(Found) + Send + Sync>) -> Result<Looking, String> {
        let begin = || -> windows::core::Result<Looking> {
            let watcher = BluetoothLEAdvertisementWatcher::new()?;
            // Many adapters only say their name when they are asked.
            watcher.SetScanningMode(BluetoothLEScanningMode::Active)?;
            let (seen, tell) = (self.seen.clone(), Arc::new(tell));
            let over = tell.clone();
            watcher.Received(&TypedEventHandler::<_, BluetoothLEAdvertisementReceivedEventArgs>::new(move |_, heard| {
                let heard = heard.ok()?;
                let address = heard.BluetoothAddress()?;
                let id = format!("{address:012x}");
                seen.lock().unwrap_or_else(PoisonError::into_inner).insert(id.clone(), (address, heard.BluetoothAddressType()?));
                tell(Found::Device(Device { id, name: heard.Advertisement()?.LocalName()?.to_string() }));
                Ok(())
            }))?;
            watcher.Stopped(&TypedEventHandler::<_, BluetoothLEAdvertisementWatcherStoppedEventArgs>::new(move |_, why| {
                if why.ok()?.Error()? != BluetoothError::Success {
                    over(Found::Over);
                }
                Ok(())
            }))?;
            watcher.Start()?;
            Ok(Looking(watcher))
        };
        begin().map_err(|error| error.to_string())
    }

    pub fn connect(&self, id: &str, patience: &Patience, heed: Heed) -> Result<Arc<dyn Wire>, String> {
        let address = self.seen.lock().unwrap_or_else(PoisonError::into_inner).get(id).copied().ok_or("not-an-adapter")?;
        Connection::open(address, patience, heed).map(|connection| Arc::new(connection) as Arc<dyn Wire>)
    }
}

struct Connection {
    device: BluetoothLEDevice,
    /// Windows hangs up once nobody holds them any more.
    services: Vec<GattDeviceService>,
    commands: Option<GattCharacteristic>,
    /// Some adapters only take commands that nobody confirms.
    how: GattWriteOption,
}

impl Connection {
    fn open((address, kind): Address, patience: &Patience, heed: Heed) -> Result<Self, String> {
        let device = wait(BluetoothLEDevice::FromBluetoothAddressWithBluetoothAddressTypeAsync(address, kind), patience)?;
        let mut connection = Self { device, services: vec![], commands: None, how: GattWriteOption::WriteWithResponse };
        // The first question makes the connection.
        let found = wait(connection.device.GetGattServicesWithCacheModeAsync(BluetoothCacheMode::Uncached), patience)?;
        is_done(found.Status().map_err(words)?)?;
        connection.services = found.Services().map_err(words)?.into_iter().collect();

        let (answers, commands) = connection.port(patience)?;
        let able = commands.CharacteristicProperties().map_err(words)?;
        if !able.contains(GattCharacteristicProperties::Write) {
            connection.how = GattWriteOption::WriteWithoutResponse;
        }
        connection.commands = Some(commands);

        let texts = heed.clone();
        answers
            .ValueChanged(&TypedEventHandler::<_, GattValueChangedEventArgs>::new(move |_, value| {
                texts(Heard::Text(bytes_in(&value.ok()?.CharacteristicValue()?)?));
                Ok(())
            }))
            .map_err(words)?;
        connection
            .device
            .ConnectionStatusChanged(&TypedEventHandler::<BluetoothLEDevice, _>::new(move |device, _| {
                if device.ok()?.ConnectionStatus()? == BluetoothConnectionStatus::Disconnected {
                    heed(Heard::Closed);
                }
                Ok(())
            }))
            .map_err(words)?;
        connection.listen(&answers, patience)?;
        Ok(connection)
    }

    fn port(&self, patience: &Patience) -> Result<(GattCharacteristic, GattCharacteristic), String> {
        for port in &PORTS {
            let Some(service) = self.services.iter().find(|service| service.Uuid().is_ok_and(|uuid| uuid == port.service)) else { continue };
            let found = wait(service.GetCharacteristicsWithCacheModeAsync(BluetoothCacheMode::Uncached), patience)?;
            is_done(found.Status().map_err(words)?)?;
            let all: Vec<_> = found.Characteristics().map_err(words)?.into_iter().collect();
            // Some copies swap the two, so what a characteristic can do counts more than its number.
            let answers = choose(&all, port.answers, GattCharacteristicProperties::Notify | GattCharacteristicProperties::Indicate);
            let commands = choose(&all, port.commands, GattCharacteristicProperties::Write | GattCharacteristicProperties::WriteWithoutResponse);
            if let (Some(answers), Some(commands)) = (answers, commands) {
                return Ok((answers, commands));
            }
        }
        Err("not-an-adapter".into())
    }

    /// Most adapters connect without being paired. The few that don't refuse at this point.
    fn listen(&self, answers: &GattCharacteristic, patience: &Patience) -> Result<(), String> {
        let able = answers.CharacteristicProperties().map_err(words)?;
        let how = if able.contains(GattCharacteristicProperties::Notify) {
            GattClientCharacteristicConfigurationDescriptorValue::Notify
        } else {
            GattClientCharacteristicConfigurationDescriptorValue::Indicate
        };
        let ask = || {
            let answer = wait(answers.WriteClientCharacteristicConfigurationDescriptorWithResultAsync(how), patience)?;
            let code = answer.ProtocolError().and_then(|code| code.Value()).ok();
            Ok::<_, String>((answer.Status().map_err(words)?, code))
        };
        let (mut status, code) = ask()?;
        // Not enough of a secret, of rights or of encryption.
        let wants_pair = status == GattCommunicationStatus::AccessDenied || matches!(code, Some(0x05 | 0x08 | 0x0c | 0x0f));
        if wants_pair && self.pair()? {
            status = ask()?.0;
        }
        is_done(status)
    }

    /// The owner takes as long as it takes, so nobody looks at the clock here.
    fn pair(&self) -> Result<bool, String> {
        let pair = || -> windows::core::Result<DevicePairingResultStatus> {
            let pairing = self.device.DeviceInformation()?.Pairing()?.Custom()?;
            pairing.PairingRequested(&TypedEventHandler::<DeviceInformationCustomPairing, DevicePairingRequestedEventArgs>::new(|_, asked| {
                let asked = asked.ok()?;
                match asked.PairingKind()? {
                    // The owner has just picked this adapter from the list, which is answer enough.
                    DevicePairingKinds::ConfirmOnly => asked.Accept(),
                    DevicePairingKinds::ConfirmPinMatch => {
                        // Windows waits for the answer as long as this is held.
                        let waiting = asked.GetDeferral()?;
                        if ask_owner(&format!("Does your adapter show the number {}?", asked.Pin()?), "", "Yes, connect", "No") {
                            asked.Accept()?;
                        }
                        waiting.Complete()
                    }
                    _ => {
                        let waiting = asked.GetDeferral()?;
                        let detail = "Add the adapter in the Bluetooth settings of Windows. The PIN is usually in its manual. Then connect again here.";
                        if ask_owner("This adapter wants a PIN", detail, "Open Bluetooth settings", "Not now") {
                            let _ = open_address("ms-settings:bluetooth");
                        }
                        waiting.Complete()
                    }
                }
            }))?;
            pairing.PairAsync(DevicePairingKinds::ConfirmOnly | DevicePairingKinds::ConfirmPinMatch | DevicePairingKinds::ProvidePin)?.join()?.Status()
        };
        pair().map(|status| [DevicePairingResultStatus::Paired, DevicePairingResultStatus::AlreadyPaired].contains(&status)).map_err(words)
    }
}

impl Wire for Connection {
    /// No command is longer than the 20 bytes every version of Bluetooth LE carries at once.
    fn write(&self, bytes: &[u8]) -> Result<(), String> {
        let commands = self.commands.as_ref().ok_or("This adapter isn’t connected.")?;
        let send = || commands.WriteValueWithResultAndOptionAsync(&buffer_of(bytes)?, self.how)?.join()?.Status();
        is_done(send().map_err(words)?)
    }
}

impl Drop for Connection {
    fn drop(&mut self) {
        self.commands = None;
        for service in self.services.drain(..) {
            let _ = service.Close();
        }
        let _ = self.device.Close();
    }
}

fn choose(all: &[GattCharacteristic], usual: GUID, able: GattCharacteristicProperties) -> Option<GattCharacteristic> {
    let fitting: Vec<_> = all.iter().filter(|one| one.CharacteristicProperties().is_ok_and(|properties| properties.0 & able.0 != 0)).collect();
    fitting.iter().find(|one| one.Uuid().is_ok_and(|uuid| uuid == usual)).or(fitting.first()).map(|one| (**one).clone())
}

fn buffer_of(bytes: &[u8]) -> windows::core::Result<IBuffer> {
    let writer = DataWriter::new()?;
    writer.WriteBytes(bytes)?;
    writer.DetachBuffer()
}
fn bytes_in(buffer: &IBuffer) -> windows::core::Result<Vec<u8>> {
    let mut bytes = vec![0; buffer.Length()? as usize];
    DataReader::FromBuffer(buffer)?.ReadBytes(&mut bytes)?;
    Ok(bytes)
}

fn is_done(status: GattCommunicationStatus) -> Result<(), String> {
    match status {
        GattCommunicationStatus::Success => Ok(()),
        GattCommunicationStatus::Unreachable => Err("The adapter is out of reach.".into()),
        GattCommunicationStatus::AccessDenied => Err("Windows doesn’t let Glovebox talk to this adapter.".into()),
        _ => Err("The adapter refused.".into()),
    }
}

#[allow(clippy::needless_pass_by_value)]
fn words(error: windows::core::Error) -> String {
    error.to_string()
}

/// For as long as somebody has the patience.
fn wait<T: RuntimeType + 'static>(asked: windows::core::Result<IAsyncOperation<T>>, patience: &Patience) -> Result<T, String> {
    let asked = asked.map_err(words)?;
    let (done, is_done) = mpsc::channel();
    asked
        .SetCompleted(&windows_future::AsyncOperationCompletedHandler::new(move |_, _| {
            let _ = done.send(());
            Ok(())
        }))
        .map_err(words)?;
    while is_done.recv_timeout(Duration::from_millis(100)) == Err(mpsc::RecvTimeoutError::Timeout) {
        if patience.is_out() {
            let _ = asked.Cancel();
            return Err("No connection after 15 seconds.".into());
        }
    }
    asked.GetResults().map_err(words)
}
