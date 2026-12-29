/**
 * What is printed on papers in the United States, with the letters that names there can have. The networks know thousands
 * more, but `tools/reading/fetch.mjs` leaves only these in them, in this order.
 */
export const LETTERS = [
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~',
  '¢§©®°±·¼½¾×¿–—‘’“”†•…™■□●○★☐☑☒✓✔✕✘',
  'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝßàáâãäåæçèéêëìíîïñòóôõöøùúûüýÿŒœŠšŽž',
].join('');
