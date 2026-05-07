import { JSSalsa20, ripemd128 } from './lib';
import { hexToUint8Array } from './util';
/*
 * Decrypt encrypted data block of keyword index (attrs.Encrypted = "2").
 * @see https://github.com/zhansliu/writemdict/blob/master/fileformat.md#keyword-index-encryption
 * @param buf an ArrayBuffer containing source data
 * @param key an ArrayBuffer holding decryption key, which will be supplied to ripemd128() before decryption
 * @return an ArrayBuffer carrying decrypted data, occupying the same memory space of source buffer
 * todo 这里的最后一个参数应该去掉
 */
export function decrypt(buf: Uint8Array, key: Uint8Array, useRipemd128 = true) {
    key = useRipemd128 ? ripemd128(key) : key;
    let byte,
        keylen = key.length,
        prev = 0x36,
        i = 0,
        len = buf.length;
    for (; i < len; i++) {
        byte = buf[i];
        byte = (byte >> 4) | (byte << 4); // & 0xFF;  <-- it's already a byte
        byte = byte ^ prev ^ (i & 0xff) ^ key[i % keylen];
        prev = buf[i];
        buf[i] = byte;
    }
    return buf;
}
export function salsaDecrypt(ciphertext: Uint8Array, encrypt_key: Uint8Array) {
    let s20 = new JSSalsa20(encrypt_key, new Uint8Array(8).fill(0));
    return s20.decrypt(ciphertext) as Uint8Array;
}
/** 只有v3能用v2可以强制读取,原来的v2在Py下也不能用... */
export function salsaDecryptByUserId(regCode: string, userId: string) {
    let userIdArray: Uint8Array = new Uint8Array(Buffer.from(userId));
    let regCodeArray = hexToUint8Array(regCode);
    let userIdDigest = ripemd128(userIdArray);
    let s20 = new JSSalsa20(userIdDigest, new Uint8Array(8).fill(0));
    return s20.decrypt(regCodeArray) as Uint8Array;
}
