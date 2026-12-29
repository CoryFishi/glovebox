// Makes networks in the ONNX format smaller. Such a file is a protobuf message, and the numbers of its fields are in
// https://github.com/onnx/onnx/blob/main/onnx/onnx.proto

const [NOTE, GRAPH] = [6, 7];
const [STEP, TENSOR, OUTPUT, BETWEEN] = [1, 5, 12, 13];
const [SIZE, TYPE, NAME, VALUES] = [1, 2, 8, 9];
const [FLOAT, HALF] = [1, 10];

/** Leaves only some columns of the last layer. Each of the `all` columns there stands for a letter. */
export function onlyColumns(model, columns, all) {
  return changedGraph(model, {
    [TENSOR]: (tensor) => {
      const parts = partsOf(tensor);
      const sizes = parts.filter(({ field }) => field === SIZE);
      if (sizes.at(-1)?.value !== all) return tensor;
      const values = floatsIn(parts.find(({ field }) => field === VALUES).content);
      const left = Float32Array.from({ length: (values.length / all) * columns.length }, (_, at) => values[Math.floor(at / columns.length) * all + columns[at % columns.length]]);
      return messageOf(parts.map((part) => (part === sizes.at(-1) ? { field: SIZE, value: columns.length } : part.field === VALUES ? { field: VALUES, content: bytesOf(left) } : part)));
    },
    // Its size isn't the same any more. Whoever loads the network finds it out.
    [OUTPUT]: (output) => messageOf(partsOf(output).filter(({ field }) => field === 1)),
  });
}

/** Stores the weights with half as many digits, which are enough to read as well. The network widens them when it is loaded. */
export function halved(model) {
  const steps = [];
  const small = changedGraph(model, {
    [TENSOR]: (tensor) => {
      const parts = partsOf(tensor);
      const one = (wanted) => parts.find(({ field }) => field === wanted);
      if (one(TYPE).value !== FLOAT || !one(VALUES) || one(VALUES).content.length < 1024) return tensor;
      const name = one(NAME).content;
      const halfName = Buffer.concat([name, Buffer.from('/half')]);
      const to = messageOf([{ field: 1, content: Buffer.from('to') }, { field: 3, value: FLOAT }, { field: 20, value: 2 }]);
      steps.push({ field: STEP, content: messageOf([{ field: 1, content: halfName }, { field: 2, content: name }, { field: 4, content: Buffer.from('Cast') }, { field: 5, content: to }]) });
      const half = bytesOf(new Float16Array(floatsIn(one(VALUES).content)));
      return messageOf(parts.map((part) => (part.field === TYPE ? { field: TYPE, value: HALF } : part.field === NAME ? { field: NAME, content: halfName } : part.field === VALUES ? { field: VALUES, content: half } : part)));
    },
  });
  // They come first, because a step can only use what is there already.
  return changed(small, { [GRAPH]: (graph) => messageOf([...steps, ...partsOf(graph)]) });
}

/** Its license wants a changed file to say so. */
export const noted = (model, note) => messageOf([...partsOf(model).filter(({ field }) => field !== NOTE), { field: NOTE, content: Buffer.from(note) }]);

/** What is known about the values between the steps only helps people who look at the network. */
const changedGraph = (model, changes) =>
  changed(model, { [GRAPH]: (graph) => changed(messageOf(partsOf(graph).filter(({ field }) => field !== BETWEEN)), changes) });

const changed = (message, changes) => messageOf(partsOf(message).map((part) => (changes[part.field] ? { field: part.field, content: changes[part.field](part.content) } : part)));

const floatsIn = (bytes) => new Float32Array(Uint8Array.from(bytes).buffer);
const bytesOf = (values) => Buffer.from(values.buffer);

/** The parts of a message in their order. A part is a number, or bytes that may be a message of their own. */
function partsOf(message) {
  const parts = [];
  let at = 0;
  const number = () => {
    let [value, times] = [0n, 1n];
    for (;;) {
      const byte = message[at++];
      value += BigInt(byte % 128) * times;
      if (byte < 128) return value;
      times *= 128n;
    }
  };
  while (at < message.length) {
    const start = at;
    const key = Number(number());
    const [field, kind] = [key >> 3, key % 8];
    if (kind === 0) {
      const value = number();
      parts.push({ field, value: Number(value), all: message.subarray(start, at) });
      continue;
    }
    const length = kind === 2 ? Number(number()) : kind === 5 ? 4 : 8;
    at += length;
    parts.push({ field, content: message.subarray(at - length, at), all: message.subarray(start, at) });
  }
  return parts;
}

/** The other way around. Parts that didn't change still have all their bytes. */
const messageOf = (parts) =>
  Buffer.concat(parts.flatMap(({ field, value, content, all }) => (all ? [all] : content ? [numberOf(field * 8 + 2), numberOf(content.length), content] : [numberOf(field * 8), numberOf(value)])));

function numberOf(value) {
  const bytes = [];
  for (; value > 127; value = Math.floor(value / 128)) bytes.push((value % 128) + 128);
  return Buffer.from([...bytes, value]);
}
