const MOD_ADLER = 65521n;
/** 本项目中只需要32位的验证就可以 */
export function adler32(list: Uint8Array) {
  let len = list.length;
  var a = 1n,
    b = 0n;
  let index;

  for (index = 0; index < len; ++index) {
    a = (a + BigInt(list[index])) % MOD_ADLER;
    b = (b + a) % MOD_ADLER;
  }

  return Number((b << 16n) | a);
}