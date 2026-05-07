import { TextDecoder } from 'util';
import { adler32 } from './lib';
import { XMLParser } from 'fast-xml-parser';
import { BlockIndexItem } from './type';
import MS from 'magic-string';

export function resolve(value: any[]) {
    return Promise.resolve(value);
}

export function newUint8Array(buf: Buffer, offset: number, len: number) {
    const ret = new Uint8Array(len);
    buf.copy(ret, 0, offset, offset + len);
    return ret;
}

export const REGEXP_STRIPKEY = {
    mdx: /[()., '/\\@_-]()/g,
    mdd: /([.][^.]*$)|[()., '/\\@_-]/g, // strip '.' before file extension that is keeping the last period
};

export function readUTF16(buf: Buffer, len: number) {
    return new TextDecoder('utf-16le').decode(newUint8Array(buf, 0, len));
}
export function readUTF8(buf: Buffer, len: number) {
    return new TextDecoder('utf-8').decode(newUint8Array(buf, 0, len));
}

/*
 * Create a Record Block Table object to load record block info from record section in mdx/mdd file.
 * Retrived data is stored in an Uint32Array which contains N pairs of (offset_comp, offset_decomp) value,
 * where N is number of record blocks.
 *
 * When looking up a given key for its definition:
 *   1. Search KEY_INDEX to locate keyword block containing the given key.
 *   2. Scanning the found keyword block to get its record offset and size.
 *   3. Search RECORD_BLOCK_TABLE to get record block containing the record.
 *   4. Load the found record block, using its offset and size to retrieve record content.
 *
 * @see https://github.com/zhansliu/writemdict/blob/master/fileformat.md#record-section
 * 这个就是索引块,通过索引找到这块,然后查询
 * 通过bigint转number,可以保证2**53位长度内的数据准确,虽然暂时打不到64位,但是长度够用了
 */
export function createRecordBlockTable() {
    let pos = 0; // current position
    let arr: BigUint64Array; // backed BigUint64Array
    return {
        /** [压缩尺寸,未压缩尺寸,...] */
        get list() {
            let list: BlockIndexItem[] = [];

            for (let i = 0; i < arr.length - 2; i += 2) {
                list.push({
                    compOffset: Number(arr[i]),
                    compSize: Number(arr[i + 2] - arr[i]),
                    decompOffset: Number(arr[i + 1]),
                    decompSize: Number(arr[i + 3] - arr[i + 1]),
                });
            }
            return list;
        },
        // Allocate required ArrayBuffer for storing record block table, where len is number of record blocks.
        /** 分配多一个是因为最后一个是结束位置 */
        alloc: function (len: number) {
            arr = new BigUint64Array(len * 2);
        },
        // Store offset pair value (compressed & decompressed) for a record block
        // NOTE: offset_comp is absolute offset counted from start of mdx/mdd file.
        put: function (offset_comp: number, offset_decomp: number) {
            arr[pos++] = BigInt(offset_comp);
            arr[pos++] = BigInt(offset_decomp);
        },
        // Given offset of a keyword after decompression, return a record block info containing it, else undefined if not found.
        /** 二分法查询? 感觉不像,因为val先乘以2再加一? 但是查offset是查解压后的位置,应该是二分 */

        find: function (/** 解压缩的偏移值 */ offset: number) {
            /** 最右侧 */
            let right = (arr.length >> 1) - 1;
            /** 最左侧 */
            let left = 0;
            let mid = left + ((right - left) >> 1);

            let val = arr[(mid << 1) + 1];
            // 如果大于最后一个值，或者小于0直接返回
            if (offset > arr[(right << 1) + 1] || offset < 0) {
                return;
            }

            while (true) {
                if (right - left <= 1) {
                    if (mid < right) {
                        return {
                            block_no: mid,
                            comp_offset: Number(arr[(mid <<= 1)]),
                            comp_size: Number(arr[mid + 2] - arr[mid]),
                            decomp_offset: Number(arr[mid + 1]),
                            decomp_size: Number(arr[mid + 3] - arr[mid + 1]),
                        };
                    } else {
                        return;
                    }
                }

                offset < val ? (right = mid) : (left = mid);
                mid = left + ((right - left) >> 1);
                val = arr[(mid << 1) + 1];
            }
        },
    };
}

export function getGlobalStyle(stylesheet: string) {
    let res: string[][] = [],
        i = 0;
    stylesheet.split('\n').forEach((e) => {
        if (!e) return;
        if (isNaN(Number(e))) {
            if (!res[i]) res[i] = [''];
            e.indexOf('/') < 0 ? (res[i][0] += ' ' + e) : res[i].push(e);
        } else {
            i++;
        }
    });

    return res;
}
// 重写样式解析.但是不确定世纪样式是什么,猜测性解析
export function parseRes(str: string, style: any[]) {
    let indexMath = /`(\d+)`/dg;
    let list: { style: [string, string] | [string] | undefined; range: [number, number] }[] = [];
    let match: RegExpExecArray | null;
    let ms = new MS(str);

    while ((match = indexMath.exec(str))) {
        const styleIndex = +match[1];
        const strRange = match.indices![0];
        ms.remove(...strRange);
        let styleItem = style[styleIndex];
        list.push({ style: styleItem, range: match.indices![0] });
    }
    for (let i = 0; i < list.length; i++) {
        const current = list[i];
        if (!current.style) {
            continue;
        } else if (current.style.length === 1) {
            ms.appendRight(current.range[1], current.style[0]);
        } else {
            const next = list[i + 1];
            const replaceRange = next ? [current.range[1], next.range[0]] : [current.range[1], str.length];
            if (replaceRange[0] === replaceRange[1]) {
                continue;
            }
            ms.update(replaceRange[0], replaceRange[1], `${current.style[0]}${str.slice(...replaceRange)}${current.style[1]}`);
        }
    }
    return ms.toString();
}

export function coerceBoolean(str: string) {
    if (str === 'Yes') {
        return true;
    } else if (str === 'No') {
        return false;
    }
}
export function coerceNumber(str: string) {
    return Number.parseFloat(str);
}
export function checksumAdler32(buffer: Buffer | Uint8Array, checksum: number) {
    return adler32(buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)) === checksum;
}

export function hexToUint8Array(hex: string) {
    let length = hex.length / 2;
    let array = new Uint8Array(length);
    for (let i = 0; i < length; i++) {
        array[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return array;
}

export const xMLParser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '' });
