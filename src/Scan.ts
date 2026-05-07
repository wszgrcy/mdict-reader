import { lzo } from './lib';
import { checksumAdler32, createRecordBlockTable, hexToUint8Array, newUint8Array, xMLParser } from './util';
import {
    DataBlockItem,
    keyIndexItem,
    Keyword,
    ParsedResult,
    ReadBufferAsset,
    ReadWord,
    RecordBlockSummary,
    ResolvedDictionary,
    ResolvedLibraryData,
    ResolvedV3Dictionary,
    ResolvedV3LibraryData,
    V3KeyBlockIndexInfo,
    V3ResolvedBlock,
    WordIndexItem,
} from './type';
import { inflateSync } from 'zlib';
import { TextDecoder } from 'util';
import { decrypt, salsaDecrypt, salsaDecryptByUserId } from './crypt';
import { ripemd128 } from './lib/ripemd128';
import { h64 } from 'xxhashjs';
import { BlockScanCache } from './block-cache';
export class ScanBuilder {
    static build(
        attrs: ResolvedDictionary | ResolvedLibraryData | ResolvedV3Dictionary | ResolvedV3LibraryData,
        readBuffer: (start: number, length: number) => Promise<Buffer>
    ): Scan {
        if (attrs.GeneratedByEngineVersion >= 1 && attrs.GeneratedByEngineVersion < 2) {
            return new ScanV1(attrs as ResolvedDictionary, readBuffer);
        } else if (attrs.GeneratedByEngineVersion >= 2 && attrs.GeneratedByEngineVersion < 3) {
            return new ScanV2(attrs as ResolvedDictionary, readBuffer);
        } else if (attrs.GeneratedByEngineVersion >= 3) {
            return new ScanV3(attrs as ResolvedV3Dictionary, readBuffer);
        }
    }
}
export abstract class Scan {
    protected decoder: TextDecoder;
    protected bpu: number;
    public abstract version: number;
    protected encrypted_key: Uint8Array;
    offset: number;
    buf: Buffer;
    protected Encoding: string = '';
    constructor(protected attrs: ResolvedDictionary | ResolvedLibraryData | ResolvedV3Dictionary, protected readBuffer: (start: number, length: number) => Promise<Buffer>) {
        if (Object.prototype.hasOwnProperty.call(attrs, 'Encoding')) {
            this.Encoding = (attrs as ResolvedDictionary).Encoding;
        }
        this.Encoding ||= 'UTF-16';
        this.bpu = this.Encoding === 'UTF-16' ? 2 : 1;
        this.decoder = new TextDecoder(this.Encoding);
    }
    setEncryptedKey(regCode: string, userId: string) {
        this.encrypted_key = salsaDecryptByUserId(regCode, userId);
    }
    set(buf: Buffer) {
        this.offset = 0;
        this.buf = buf;
        return this;
    }
    init(buf: Buffer) {
        let scan = ScanBuilder.build(this.attrs, this.readBuffer);
        if (this.encrypted_key) {
            scan.encrypted_key = this.encrypted_key;
        }
        scan.offset = 0;
        scan.buf = buf;
        return scan as typeof this;
    }
    /** 前进的是字节 1字节 8位, 位就是8位 32位 64位那个位 */
    forward(len: number) {
        this.offset += len;
        return this;
    }

    // MDict file format uses big endian to store number
    // 32-bit unsigned int
    readInt() {
        return [this.buf.readUInt32BE(this.offset), this.forward(4)][0] as number;
    }
    abstract readNum(): number;
    readUint16() {
        return [this.buf.readUInt16BE(this.offset), this.forward(2)][0] as number;
    }
    readUint64() {
        return [Number(this.buf.readBigUInt64BE(this.offset)), this.forward(8)][0] as number;
    }

    readUint8() {
        return [this.buf.readUInt8(this.offset), this.forward(1)][0] as number;
    }
    abstract readShort(): number;
    readUInt32LE() {
        return [this.buf.readUInt32LE(this.offset), this.forward(4)][0] as number;
    }
    readUInt32BE() {
        return [this.buf.readUInt32BE(this.offset), this.forward(4)][0] as number;
    }
    // Read data to an Uint8Array and decode it to text with specified encoding.
    // Text length in bytes is determined by searching terminated NUL.
    // NOTE: After decoding the text, it is need to forward extra "tail" bytes according to specified encoding.
    readText() {
        let len = this.searchTextLen(this.offset);
        return [this.decoder.decode(newUint8Array(this.buf, this.offset, len)), this.forward(len + this.bpu)][0] as string;
    }

    private searchTextLen(offset: number) {
        let mark = offset;
        if (this.Encoding === 'UTF-16') {
            while (this.buf.readUInt16BE(offset)) {
                offset += this.bpu;
                /* scan for \u0000 */
            }
            return offset - mark;
        } else {
            while (this.buf.readUInt8(offset++)) {
                /* scan for NUL */
            }
            return offset - mark - 1;
        }
    }

    readBlock(compSize: number, decompSize: number, decryptor?): Scan {
        /** 前两个字节是压缩类型,在py上没判断,直接认为死的0x20 00 00 00 ,反正等于2肯定是inflate */
        let encryptionCompressionInfo = this.readUInt32LE();
        let checksum = this.readUInt32BE();
        // compression type, 0 = non, 1 = lzo, 2 = gzip
        let compMode = encryptionCompressionInfo & 0xf;
        let encryptionMode = (encryptionCompressionInfo >> 4) & 0xf;
        let encryptionSize = (encryptionCompressionInfo >> 8) & 0xff;
        let buffer = this.buf.subarray(this.offset);
        let data: Uint8Array = buffer;
        let key: Uint8Array = this.encrypted_key ?? ripemd128(new Uint8Array(buffer.subarray(12, 16)));

        if (this.version < 3) {
            let size = compSize - 8;
            this.buf.copy(data, 0, this.offset, this.offset + size);

            if (decryptor) {
                // ?来自py的解析,没说明为啥这么写,但是这么写就没问题
                let passkey = new Uint8Array(8);
                this.buf.copy(passkey, 0, this.offset - 4, this.offset); // key part 1: checksum
                passkey.set([0x95, 0x36, 0x00, 0x00], 4); // key part 2: fixed data
                data = decryptor(data, passkey);
            }
        } else {
            if (encryptionMode === 0) {
                data = buffer;
            } else if (encryptionMode === 1) {
                let head = decrypt(buffer.subarray(0, encryptionSize), key, false);
                let tempData = new Uint8Array(head.length + buffer.length - encryptionSize);
                tempData.set(head);
                buffer.copy(tempData, head.length, encryptionSize);
                data = tempData;
            } else if (encryptionMode === 2) {
                let head: Uint8Array = salsaDecrypt(buffer.subarray(0, encryptionSize), key);
                let compData = new Uint8Array(head.length + buffer.subarray(encryptionSize).length);
                compData.set(head);
                buffer.copy(compData, head.length, encryptionSize);
                data = compData;
            } else {
                throw new Error(`不支持的加密模式${encryptionMode}`);
            }
        }
        if (this.version === 3 && !checksumAdler32(data, checksum)) {
            throw new Error(`解密校验失败(v3)`);
        }
        let decompBlock: Buffer;
        if (compMode === 0) {
            decompBlock = Buffer.from(data);
        } else if (compMode === 1) {
            let object = { inputBuffer: data, outputBuffer: undefined };
            lzo.decompress(object);
            decompBlock = Buffer.from(object.outputBuffer);
        } else if (compMode === 2) {
            decompBlock = inflateSync(data);
        } else {
            throw new Error(`不支持的压缩模式${compMode}`);
        }
        if (this.version < 3 && !checksumAdler32(decompBlock, checksum)) {
            throw new Error(`解压校验失败`);
        }
        if (decompBlock.length !== decompSize) {
            throw new Error(`解压长度与数据不一致`);
        }

        return this.set(decompBlock);
    }
    abstract readTextSized(num: number): string;
    protected readKeywordIndex(object: { blockLength?: number }) {
        let offset = 0;
        let keyword_index: keyIndexItem[] = new Array();
        let i = 0;
        let size: number;
        while (this.buf.length !== this.offset) {
            keyword_index.push({
                num_entries: [this.readNum(), (size = this.readShort())][0],
                // UNUSED, can be ignored
                //          first_size:  size = this.readShort(),
                first_word: [this.readTextSized(size), (size = this.readShort())][0] as string,
                // UNUSED, can be ignored
                //          last_size:   size = this.readShort(),
                last_word: this.readTextSized(size) as string,
                comp_size: (size = this.readNum()),
                decomp_size: this.readNum(),
                // extra fields
                offset: offset, // offset of the first byte for the target key block in mdx/mdd file
                index: i, // index of this key index, used to search previous/next block
            });
            offset += size;
        }
        if (object.blockLength && object.blockLength !== keyword_index.length) {
            throw new Error(`读取关键字索引失败`);
        }
        return keyword_index;
    }
    abstract readKeyIndex(data: any): Promise<{ keyword: { len: number; key_blocks_len: number }; list: keyIndexItem[] }>;

    read_record_block(input: Buffer, record_summary: Omit<RecordBlockSummary, Exclude<keyof RecordBlockSummary, 'num_blocks' | 'block_pos'>>) {
        let table = createRecordBlockTable();
        let scanner = this.set(input);
        let size = record_summary.num_blocks;
        let record_index = new Array<{ comp_size: number; decomp_size: number }>(size);
        let p0 = record_summary.block_pos;
        let p1 = 0;

        table.alloc(size + 1);
        for (let i = 0, rdx: { comp_size: number; decomp_size: number }; i < size; i++) {
            record_index[i] = rdx = {
                comp_size: scanner.readNum(),
                decomp_size: scanner.readNum(),
            };
            table.put(p0, p1);
            p0 += rdx.comp_size;
            p1 += rdx.decomp_size;
        }
        table.put(p0, p1);
        return table;
    }
    protected read_record_summary(input: Buffer, pos: number) {
        let scanner = this.set(input);
        let record_summary: RecordBlockSummary = {
            num_blocks: scanner.readNum(),
            num_entries: scanner.readNum(),
            index_len: scanner.readNum(),
            blocks_len: scanner.readNum(),
            // extra field
            len: scanner.offset, // actual length of record section (excluding record block index), letying with engine version attribute
            block_pos: 0,
        };
        // start position of record block from head of mdx/mdd file
        record_summary.block_pos = pos + record_summary.index_len + record_summary.len;

        return record_summary;
    }
    parser(pos: number): Promise<ParsedResult> {
        let blockScanCache = new BlockScanCache();
        return this.readKeyIndex(pos).then(async (result) => {
            pos += result.keyword.len;
            let keyIndexList = result.list;
            let keyBlockStart = pos;
            let keyBlock = async function* (this: Scan) {
                let start = keyBlockStart;
                let lastItem: WordIndexItem;

                for (let i = 0; i < keyIndexList.length; i++) {
                    const item = keyIndexList[i];
                    let scan = this.init(await this.readBuffer(start, [item.comp_size, (start += item.comp_size)][0])).readBlock(item.comp_size, item.decomp_size);
                    for (let j = 0; j < item.num_entries; j++) {
                        let offset = scan.readNum();
                        if (lastItem) {
                            lastItem.size = offset - lastItem.offset;
                            yield lastItem;
                        }

                        lastItem = {
                            word: scan.readText(),
                            offset,
                        };
                    }
                }
                yield lastItem;
            }.bind(this);
            pos += result.keyword.key_blocks_len;
            let summaryResult = this.read_record_summary(await this.readBuffer(pos, 32), pos);
            pos += summaryResult.len;
            let tableResult = this.read_record_block(await this.readBuffer(pos, summaryResult.index_len), summaryResult);
            let getScan = async (input: WordIndexItem) => {
                let blockInfo = tableResult.find(input.offset);
                if (!blockScanCache.has(blockInfo.comp_offset)) {
                    blockScanCache.add(
                        blockInfo.comp_offset,
                        this.readBuffer(blockInfo.comp_offset, blockInfo.comp_size).then((item) => {
                            let scan = this.init(item).readBlock(blockInfo.comp_size, blockInfo.decomp_size, undefined);
                            return scan;
                        })
                    );
                }
                let scan: Scan = await blockScanCache.get(blockInfo.comp_offset);
                scan = scan.init(scan.buf);
                scan.forward(input.offset - blockInfo.decomp_offset);
                return scan;
            };

            return {
                keyIndexList,
                keyBlock: keyBlock,
                readWord: async (input) => {
                    let scan: Scan = await getScan(input);
                    return scan.readText();
                },
                readBufferAsset: async (input) => {
                    let scan: Scan = await getScan(input);
                    return scan.buf.subarray(scan.offset, input.size === undefined ? scan.buf.length : scan.offset + input.size);
                },
            };
        });
    }
}

export class ScanV1 extends Scan {
    private readonly tail = 0;
    public readonly version: number = 1;

    readTextSized(len: number) {
        len *= this.bpu;
        return [this.decoder.decode(newUint8Array(this.buf, this.offset, len)), this.forward(len + this.tail)][0] as string;
    }

    readNum() {
        return this.readInt();
    }
    readShort() {
        return this.readUint8();
    }
    override async readKeyIndex(position: number) {
        let buffer = await this.readBuffer(position, 16);
        let scan = this.set(buffer);
        let object: Keyword = {
            blockLength: scan.readNum(),
            num_entries: scan.readNum(),
            key_index_comp_len: scan.readNum(),
            key_blocks_len: scan.readNum(),
            len: scan.offset,
        };

        buffer = await this.readBuffer(position + scan.offset, object.key_index_comp_len);
        /** v1版本没有压缩,所以不需要读块处理 */
        let scanner = this.set(buffer);
        object.len += object.key_index_comp_len;

        return { keyword: object, list: scanner.readKeywordIndex(object) };
    }
}
export class ScanV2 extends Scan {
    private readonly tail = this.bpu;
    readonly version = 2;
    private decrypt = (this.attrs as ResolvedDictionary).Encrypted & 0x2 ? decrypt : undefined;

    readTextSized(len: number) {
        len *= this.bpu;
        return [this.decoder.decode(newUint8Array(this.buf, this.offset, len)), this.forward(len + this.tail)][0] as string;
    }
    private readBigInt() {
        return ([this.buf.readBigUInt64BE(this.offset), this.forward(8)] as const)[0];
    }
    /** 这里原来应该是读的64位整数 */
    readNum() {
        return Number(this.readBigInt());
    }
    readShort() {
        return this.readUint16();
    }

    override async readKeyIndex(position: number) {
        let inputPosition = position;
        let buffer = await this.readBuffer(position, 44);
        // 强制解密
        if ((this.attrs as ResolvedDictionary).Encrypted & 0x1) {
            position += 44;
            let value = 0x02000000;
            if (this.set(await this.readBuffer(position, 4)).readUInt32BE() !== value) {
                throw new Error(`强制解密失败`);
            }
            let startPosition = position;
            position += 8;
            let index: number;
            do {
                let buffer = await this.readBuffer(position, 1024);
                let i = 0;
                while (i < buffer.length && buffer.readUInt32BE(i) !== value && (i++ || true)) {}

                index = i === buffer.length ? -1 : i;
                position += index !== -1 ? index : position;
            } while (index === -1);
            let buffer = await this.readBuffer(startPosition, position - startPosition);
            let passkey = new Uint8Array(8);
            buffer.copy(passkey, 0, 4, 8); // key part 1: checksum
            passkey.set([0x95, 0x36, 0x00, 0x00], 4); // key part 2: fixed data
            let data = decrypt(buffer.subarray(8), passkey);
            let newBuffer = Buffer.concat([buffer.subarray(0, 8), data]);
            newBuffer = inflateSync(newBuffer.subarray(8));
            if (!checksumAdler32(newBuffer, buffer.subarray(4, 8).readUInt32BE())) {
                throw new Error(`暴力破解校验失败`);
            }
            let list = this.set(newBuffer).readKeywordIndex({});
            return { list, keyword: { len: position - inputPosition, key_blocks_len: list.map((item) => item.comp_size).reduce((a, b) => a + b, 0) } };
        } else {
            let scan = this.set(buffer);
            let object: Partial<Keyword> = {
                blockLength: scan.readNum(),
                num_entries: scan.readNum(),
                key_index_decomp_len: scan.readNum(), // Ver >= 2.0 only
                key_index_comp_len: scan.readNum(),
                key_blocks_len: scan.readNum(),
            };
            let checksum = scan.readUInt32BE();
            if (!checksumAdler32(scan.buf.subarray(0, 40), checksum)) {
                throw new Error(`Key Block数据摘要部分校验失败(v2)`);
            }
            object.len = scan.offset;

            buffer = await this.readBuffer(position + scan.offset, object.key_index_comp_len);

            let scanner = this.set(buffer).readBlock(object.key_index_comp_len, object.key_index_decomp_len, this.decrypt) as ScanV2;

            object.len += object.key_index_comp_len;
            return { keyword: object as Keyword, list: scanner.readKeywordIndex(object as Keyword) };
        }
    }
}

export class ScanV3 extends Scan {
    private readonly tail = this.bpu;
    readonly version = 3;
    constructor(protected attrs: ResolvedV3Dictionary, protected readBuffer: (start: number, length: number) => Promise<Buffer>) {
        super(attrs, readBuffer);
        this.Encoding = 'UTF-8';
        this.bpu = 1;
        this.decoder = new TextDecoder(this.Encoding);
        if (attrs.UUID) {
            let mid = (attrs.UUID.length + 1) >> 1;
            this.encrypted_key = hexToUint8Array(h64().update(attrs.UUID.slice(0, mid)).digest().toString(16) + h64().update(attrs.UUID.slice(mid)).digest().toString(16));
        }
    }
    checksum() {
        return this.readUInt32BE();
    }
    readTextWithBuffer(len: number) {
        let buffer = this.buf.subarray(this.offset, this.offset + len);
        return [this.decoder.decode(buffer), this.forward(len)][0] as string;
    }
    readTextSized(len: number) {
        len *= this.bpu;
        return [this.decoder.decode(newUint8Array(this.buf, this.offset, len)), this.forward(len + this.tail)][0] as string;
    }

    private readBigInt() {
        return ([this.buf.readBigUInt64BE(this.offset), this.forward(8)] as const)[0];
    }
    /** 这里原来应该是读的64位整数 */
    readNum() {
        return Number(this.readBigInt());
    }
    readShort() {
        return this.readUint16();
    }
    override async readKeyIndex(item: V3ResolvedBlock) {
        let offset = 0;
        let keyword_index: keyIndexItem[] = new Array();

        for (let i = 0, size: number; i < item.dataBlockList.length; i++) {
            let dataBlockItem = item.dataBlockList[i];
            let scan = this.set(await this.readBuffer(dataBlockItem.offset, dataBlockItem.compSize)).readBlock(dataBlockItem.compSize, dataBlockItem.decompSize);
            while (scan.buf.length !== scan.offset) {
                keyword_index.push({
                    num_entries: [this.readUInt32BE(), (size = this.readShort())][0],
                    // UNUSED, can be ignored
                    //          first_size:  size = this.readShort(),
                    first_word: [this.readTextWithBuffer(size), this.forward(1), (size = this.readShort())][0] as string,
                    // UNUSED, can be ignored
                    //          last_size:   size = this.readShort(),
                    last_word: [this.readTextWithBuffer(size), this.forward(1)][0] as string,
                    comp_size: (size = this.readUInt32BE()),
                    decomp_size: this.readUInt32BE(),
                    // extra fields
                    offset: offset, // offset of the first byte for the target key block in mdx/mdd file
                    index: i, // index of this key index, used to search previous/next block
                });
                offset += size;
            }
        }
        if (keyword_index.length !== +(item.blockInfo as V3KeyBlockIndexInfo).KeyBlockIndex.blockCount) {
            throw new Error(`解析的KeyBlock数量不一致`);
        }
        return { keyword: {} as any, list: keyword_index };
    }

    async readNewBlock(position: number): Promise<V3ResolvedBlock> {
        let start = position;
        let buffer = await this.readBuffer(position, 24);
        let scan = this.set(buffer);
        let blockType = scan.readUInt32BE();

        let allBytes = scan.readUint64();
        /** data块数量 */
        let dataLength = scan.readUInt32BE();
        let dataBytes = scan.readUint64();
        let dataBlockList: DataBlockItem[] = [];
        let blockInfo: Record<string, string>;
        position += 24;
        let dataStart = position;
        // 数据是一个数组,info是一个
        for (let i = 0; i < dataLength + 1; i++) {
            if (i === dataLength) {
                if (dataStart + dataBytes !== position) {
                    throw new Error(`data block读取错误`);
                }
            }
            buffer = await this.readBuffer(position, 8);
            let scan = this.set(buffer);
            position += 8;
            let decompSize = scan.readUInt32BE();
            let compSize = scan.readUInt32BE();
            if (i === dataLength) {
                let scan = this.set(await this.readBuffer(position, compSize)).readBlock(compSize, decompSize);
                let text = this.decoder.decode(scan.buf);
                blockInfo = xMLParser.parse(text);
            } else {
                dataBlockList.push({
                    offset: position,
                    decompSize,
                    compSize,
                    // 解压后的偏移
                    decompOffset: dataBlockList.length ? dataBlockList[dataBlockList.length - 1].decompSize + dataBlockList[dataBlockList.length - 1].decompOffset : 0,
                });
            }
            position += compSize;
        }
        if (dataStart + allBytes - 12 !== position) {
            throw new Error(`data info 读取错误`);
        }
        return { blockType, dataBlockList, blockInfo, end: position };
    }

    override async parser(pos: number): Promise<ParsedResult> {
        let list: V3ResolvedBlock[] = [];
        let keyIndexList: keyIndexItem[];
        let keyBlock: ParsedResult['keyBlock'];
        let readWord: ReadWord;
        let readBufferAsset: ReadBufferAsset;
        list.push(await this.readNewBlock(pos));
        list.push(await this.readNewBlock(list[list.length - 1].end));
        list.push(await this.readNewBlock(list[list.length - 1].end));
        list.push(await this.readNewBlock(list[list.length - 1].end));
        let blockScanCache = new BlockScanCache();

        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            // key index
            if (!(item.blockType ^ 0x04000000)) {
                keyIndexList = (await this.readKeyIndex(item)).list;
            } else if (!(item.blockType ^ 0x03000000)) {
                keyBlock = async function* (this: ScanV3) {
                    let lastItem: WordIndexItem;
                    for (let i = 0; i < item.dataBlockList.length; i++) {
                        let dataBlockItem = item.dataBlockList[i];
                        const scan = this.init(await this.readBuffer(dataBlockItem.offset, dataBlockItem.compSize)).readBlock(dataBlockItem.compSize, dataBlockItem.decompSize);
                        let keyIndexItem = keyIndexList[i];
                        for (let j = 0; j < keyIndexItem.num_entries; j++) {
                            let offset = scan.readNum();
                            if (lastItem) {
                                lastItem.size = offset - lastItem.offset;
                                yield lastItem;
                            }
                            lastItem = { word: scan.readText(), offset };
                        }
                    }
                    yield lastItem;
                }.bind(this);
            } else if (!(item.blockType ^ 0x02000000)) {
            } else if (!(item.blockType ^ 0x01000000)) {
                let getScan = async (input: WordIndexItem) => {
                    let blockInfo = item.dataBlockList.find((item) => input.offset >= item.decompOffset && input.offset < item.decompOffset + item.decompSize);
                    if (!blockScanCache.has(blockInfo.offset)) {
                        blockScanCache.add(
                            blockInfo.offset,
                            this.readBuffer(blockInfo.offset, blockInfo.compSize).then((item) => {
                                let scan = this.init(item).readBlock(blockInfo.compSize, blockInfo.decompSize, undefined);
                                return scan;
                            })
                        );
                    }
                    let scan: Scan = await blockScanCache.get(blockInfo.offset);
                    scan = scan.init(scan.buf);
                    scan.forward(input.offset - blockInfo.decompOffset);
                    return scan;
                };
                // todo,没有根据offset取,需要改进
                readWord = async (input) => {
                    let scan = await getScan(input);
                    return scan.readText();
                };
                readBufferAsset = async (input) => {
                    let scan = await getScan(input);
                    return scan.buf.subarray(scan.offset, input.size === undefined ? scan.buf.length : scan.offset + input.size);
                };
            }
        }
        return { keyIndexList, keyBlock, readWord: readWord, readBufferAsset };
    }
}
