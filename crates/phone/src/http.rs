use std::{
    borrow::Cow,
    io::{self, BufRead, Read, Write},
    net::TcpStream,
    time::SystemTime,
};

const HEADER_LIMIT: usize = 16 * 1024;

pub(crate) struct Request {
    pub method: String,
    pub url: String,
    pub host: String,
    pub origin: String,
    pub size: Option<u64>,
    chunked: bool,
    expect: Option<bool>,
    pub missing_host: bool,
    pub last: bool,
}

fn invalid() -> io::Error {
    io::ErrorKind::InvalidData.into()
}

impl Request {
    pub fn read(input: &mut impl BufRead) -> io::Result<Self> {
        let mut head = Vec::new();
        loop {
            if head.len() >= HEADER_LIMIT {
                return Err(invalid());
            }
            let bytes = input.fill_buf()?;
            if bytes.is_empty() {
                return Err(invalid());
            }
            let before = head.len();
            head.extend_from_slice(&bytes[..bytes.len().min(HEADER_LIMIT - before)]);
            let lines = head.iter().filter(|&&b| b == b'\n').count();
            let mut fields = vec![httparse::EMPTY_HEADER; lines.min(2000) + 1];
            let mut raw = httparse::Request::new(&mut fields);
            match raw.parse(&head).map_err(|_| invalid())? {
                httparse::Status::Partial => input.consume(head.len() - before),
                httparse::Status::Complete(end) => {
                    input.consume(end.checked_sub(before).ok_or_else(invalid)?);
                    return Self::from_head(raw);
                }
            }
        }
    }

    fn from_head(raw: httparse::Request<'_, '_>) -> io::Result<Self> {
        let method = raw.method.ok_or_else(invalid)?;
        let url = raw.path.ok_or_else(invalid)?;
        // An unknown method isn't HTTP. CONNECT would ask for a tunnel, which this server doesn't offer.
        const METHODS: &str = "ACL BIND CHECKOUT COPY DELETE GET HEAD LINK LOCK M-SEARCH MERGE MKACTIVITY MKCALENDAR MKCOL MOVE NOTIFY OPTIONS \
            PATCH POST PROPFIND PROPPATCH PURGE PUT QUERY REBIND REPORT SEARCH SOURCE SUBSCRIBE TRACE UNBIND UNLINK UNLOCK UNSUBSCRIBE";
        if !METHODS.split_ascii_whitespace().any(|known| known == method) {
            return Err(invalid());
        }
        let mut host = None;
        let mut origin = None;
        let mut size = None;
        let mut chunked = false;
        let mut expect = None;
        let mut last = raw.version != Some(1);
        for field in raw.headers {
            let value = String::from_utf8_lossy(field.value);
            match field.name.to_ascii_lowercase().as_str() {
                "host" => {
                    host.get_or_insert(value.into_owned());
                }
                "origin" => origin = Some(if origin.is_some() { String::new() } else { value.into_owned() }),
                "content-length" => {
                    if size.is_some() || !field.value.iter().all(u8::is_ascii_digit) {
                        return Err(invalid());
                    }
                    size = Some(value.parse().map_err(|_| invalid())?);
                }
                "transfer-encoding" => {
                    if chunked || !value.rsplit(',').next().is_some_and(|v| v.trim().eq_ignore_ascii_case("chunked")) {
                        return Err(invalid());
                    }
                    chunked = true;
                }
                "expect" if raw.version == Some(1) => expect = Some(value.eq_ignore_ascii_case("100-continue")),
                "connection" => last = value.split(',').any(|v| v.trim().eq_ignore_ascii_case("close")),
                _ => {}
            }
        }
        if chunked && size.is_some() {
            return Err(invalid());
        }
        Ok(Self {
            method: method.to_owned(),
            url: url.to_owned(),
            missing_host: raw.version == Some(1) && host.is_none(),
            host: host.unwrap_or_default(),
            origin: origin.unwrap_or_default(),
            size,
            chunked,
            expect,
            last,
        })
    }

    pub fn expectation_failed(&self) -> bool {
        self.expect == Some(false)
    }

    pub fn proceed(&self, mut socket: impl Write) -> io::Result<()> {
        if self.expect == Some(true) {
            socket.write_all(b"HTTP/1.1 100 Continue\r\n\r\n")?;
        }
        Ok(())
    }

    pub fn body(&self, input: &mut impl BufRead, wanted: bool) -> io::Result<Vec<u8>> {
        let mut bytes = vec![];
        if self.chunked {
            // Without a size the paper stays outside. Still let the phone finish sending it before answering.
            loop {
                let size = line(input)?;
                let httparse::Status::Complete((_, count)) = httparse::parse_chunk_size(&size).map_err(|_| invalid())? else {
                    return Err(invalid());
                };
                if count == 0 {
                    while line(input)?.len() != 2 {}
                    break;
                }
                discard(input, count)?;
                if line(input)?.len() != 2 {
                    return Err(invalid());
                }
            }
        } else if let Some(size) = self.size {
            if wanted {
                // A promise to send a large photo doesn't need the space until it starts to arrive.
                let size = usize::try_from(size).map_err(|_| invalid())?;
                while bytes.len() < size {
                    let part = input.fill_buf()?;
                    if part.is_empty() {
                        return Err(invalid());
                    }
                    let count = part.len().min(size - bytes.len());
                    if bytes.capacity() - bytes.len() < count {
                        let more = bytes.len().max(64 * 1024).max(count).min(size - bytes.len());
                        bytes.try_reserve_exact(more).map_err(io::Error::other)?;
                    }
                    bytes.extend_from_slice(&part[..count]);
                    input.consume(count);
                }
            } else {
                discard(input, size)?;
            }
        }
        Ok(bytes)
    }
}

fn discard(input: &mut impl BufRead, count: u64) -> io::Result<()> {
    if io::copy(&mut input.take(count), &mut io::sink())? != count {
        return Err(invalid());
    }
    Ok(())
}

fn line(input: &mut impl BufRead) -> io::Result<Vec<u8>> {
    let mut bytes = vec![];
    input.take(HEADER_LIMIT as u64).read_until(b'\n', &mut bytes)?;
    if !bytes.ends_with(b"\r\n") {
        return Err(invalid());
    }
    Ok(bytes)
}

/// The page gets nothing but its own files, and nobody else gets the page.
const HEADERS: &str = "Cache-Control: no-store\r\n\
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\r\n\
Cross-Origin-Resource-Policy: same-origin\r\n\
Referrer-Policy: no-referrer\r\n\
X-Content-Type-Options: nosniff\r\n";

pub(crate) struct Answer {
    status: u16,
    kind: Option<&'static str>,
    content: Cow<'static, [u8]>,
}

impl Answer {
    pub fn empty(status: u16) -> Self {
        Self { status, kind: None, content: Cow::Borrowed(&[]) }
    }

    pub fn ok(kind: &'static str, content: impl Into<Cow<'static, [u8]>>) -> Self {
        Self { status: 200, kind: Some(kind), content: content.into() }
    }

    pub fn reply(&self, mut socket: &TcpStream, last: bool) -> io::Result<()> {
        let reason = match self.status {
            200 => "OK",
            400 => "Bad Request",
            404 => "Not Found",
            410 => "Gone",
            413 => "Payload Too Large",
            415 => "Unsupported Media Type",
            417 => "Expectation Failed",
            507 => "Insufficient Storage",
            _ => "Internal Server Error",
        };
        let kind = self.kind.map_or_else(String::new, |kind| format!("Content-Type: {kind}\r\n"));
        let connection = if last { "Connection: close" } else { "Connection: keep-alive\r\nKeep-Alive: timeout=5" };
        let date = httpdate::fmt_http_date(SystemTime::now());
        let head =
            format!("HTTP/1.1 {} {reason}\r\n{HEADERS}Content-Length: {}\r\n{kind}Date: {date}\r\n{connection}\r\n\r\n", self.status, self.content.len());
        socket.write_all(head.as_bytes())?;
        socket.write_all(&self.content)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::BufReader;

    #[test]
    fn the_head_and_body_can_be_cut_anywhere() {
        let data = b"POST / HTTP/1.1\r\nHost: here\r\nContent-Length: 3\r\nExpect: 100-continue\r\n\r\nabcGET / HTTP/1.1\r\nHost: here\r\n\r\n";
        for size in 1..=data.len() {
            let mut input = BufReader::with_capacity(size, &data[..]);
            let request = Request::read(&mut input).unwrap();
            let mut reply = vec![];
            request.proceed(&mut reply).unwrap();
            assert_eq!(request.body(&mut input, true).unwrap(), b"abc");
            assert_eq!(reply, b"HTTP/1.1 100 Continue\r\n\r\n");
            assert_eq!(Request::read(&mut input).unwrap().method, "GET");
        }
    }

    #[test]
    fn broken_requests_get_no_answer() {
        for request in [
            "GIVE / HTTP/1.1\r\n\r\n",
            "GET / HTTP/1.1\r\nX: \0\r\n\r\n",
            "POST / HTTP/1.1\r\nContent-Length: 18446744073709551616\r\n\r\n",
            "POST / HTTP/1.1\r\nContent-Length: 1\r\nContent-Length: 2\r\n\r\n",
            "POST / HTTP/1.1\r\nContent-Length: 1\r\nTransfer-Encoding: chunked\r\n\r\n",
            &format!("GET /{} HTTP/1.1\r\n\r\n", "a".repeat(HEADER_LIMIT)),
        ] {
            assert!(Request::read(&mut request.as_bytes()).is_err());
        }
        let mut input = &b"POST / HTTP/1.1\r\nTransfer-Encoding: chunked\r\n\r\nffffffffffffffff\r\nabc"[..];
        let request = Request::read(&mut input).unwrap();
        assert!(request.body(&mut input, false).is_err());
    }
}
