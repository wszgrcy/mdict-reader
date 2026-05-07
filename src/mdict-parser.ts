/*
 * Based on:
 *  - An Analysis of MDX/MDD File Format by Xiaoqiang Wang (xwang)
 *    https://bitbucket.org/xwang/mdict-analysis/
 *  - GitHub: zhansliu/writemdict
 *    https://github.com/zhansliu/writemdict/blob/master/fileformat.md
 *  - Source code of mdictparser.cc, part of goldendict
 *    https://github.com/goldendict/goldendict/blob/master/mdictparser.cc
 *
 * This is free software released under terms of the MIT License.
 * You can get a copy on http://opensource.org/licenses/MIT.
 *
 * NOTE - Unsupported features:
 *
 *    i. 64-bit number used in data offset or length.
 *       Only lower 32-bit is recognized that validate value must be lower than 2^32 or 4G,
 *       due to number format supported in current Javascript standard (ECMAScript5).
 *       Huge dictionary file larger than 4G is considered out of scope for a web app IMHO.
 *
 *   ii. Encrypted keyword header which requires external or embedded regkey.
 *       Most of shared MDict dictionary files are not encrypted,
 *       and I have no intention to break protected ones.
 *       However keyword index encryption is common and supported.
 */
import { readUTF16, getGlobalStyle, coerceBoolean, coerceNumber, checksumAdler32, readUTF8, xMLParser } from './util';
import { ScanBuilder } from './Scan';
import * as fs from 'fs';
import {
    MDictHeadSectionRawData,
    ParsedResult,
    PassCode,
    ReadBufferAsset,
    ReadWord,
    ResolvedDictionary,
    ResolvedLibraryData,
    ResolvedV3Dictionary,
    ResolvedV3LibraryData,
} from './type';

export interface HeaderSection {
    GeneratedByEngineVersion: string;
    RequiredEngineVersion: string;
    Encrypted: number;
    Format: string;
    CreationDate: string;
    Compact: string;
    Compat: string;
    KeyCaseSensitive: string;
    Description: string;
    Title: string;
    DataSourceFormat: string;
    StyleSheet: string;
    RegisterBy: string;
    RegCode: string;
    StripKey: string;
}

/**
 * Parse a MDictParser dictionary/resource file (mdx/mdd).
 * @param file a File/Blob object
 * @return Q.Promise<Mdict> | never>{num_blocks: *, num_entries: *, index_len: *, blocks_len: *, len: *} | never | never>{num_blocks: *, num_entries: *, index_len: *, blocks_len: *, len: (*|number)} | never | never> Promise object which will resolve to a lookup private.
 */
export class MDictParser {
    /** mdx的头信息 */
    protected mdxHeadData: ResolvedDictionary | ResolvedV3Dictionary;
    /** mdd的头信息 */
    protected mddHeadData: ResolvedLibraryData | ResolvedV3LibraryData;

    private scan: ReturnType<typeof ScanBuilder['build']>;

    /** 用不到. */
    StyleSheet: string[][];
    /** key索引块 */
    KEY_BLOCK: ParsedResult['keyBlock'];

    private filePromise: Promise<number>;
    protected readWord: ReadWord;
    protected readBufferAsset: ReadBufferAsset;
    constructor(private file: string, private passCode: PassCode) {}

    public async init() {
        let pos = 0;
        // 0 ,4 是头的长度,32位
        await this.read(0, 4).then(async (buffer) => {
            const headerLength = buffer.readUInt32BE(0);
            let res = await this.read(4, headerLength);
            const headerRemainLen = await this.read_header_sect(res, headerLength, 4);
            pos += headerRemainLen + 4;
            if (this.passCode) {
                this.scan.setEncryptedKey(this.passCode.regCode, this.passCode.userId);
            }
            return this.scan.parser(pos).then((result) => {
                this.KEY_BLOCK = result.keyBlock;
                this.readWord = result.readWord;
                this.readBufferAsset = result.readBufferAsset;
            });
        });
    }

    /**
     * Read header section, parse dictionary attributes and config scanner according to engine version attribute.
     * @see https://github.com/zhansliu/writemdict/blob/master/fileformat.md#header-section
     * @param input sliced file (start = 4, length = len + 48), header string + header section (max length 48)
     * @param len lenghth of header_str
     * @return [remained length of header section (header_str and checksum, = len + 4), original input]
     */
    private async read_header_sect(input: Buffer, len: number, start: number) {
        let endUint = [input.readUint8(input.length - 2), input.readUint8(input.length - 1)] as const;
        let header_str: string;
        if (endUint[0] === 0 && endUint[1] === 0) {
            header_str = readUTF16(input, len).replace(/\0$/, ''); // need to remove tailing NUL
        } else {
            header_str = readUTF8(input, len);
        }
        const { Dictionary, Library_Data, ZDB }: MDictHeadSectionRawData = xMLParser.parse(header_str); // parse dictionary attributes
        // v3头
        if (ZDB) {
            if (ZDB.ContentType === 'Binary') {
                this.mddHeadData = {
                    GeneratedByEngineVersion: coerceNumber(ZDB.GeneratedByEngineVersion),
                    RequiredEngineVersion: coerceNumber(ZDB.RequiredEngineVersion),
                    ContentType: ZDB.ContentType,
                    RegisterBy: ZDB.RegisterBy,
                    Description: ZDB.Description,
                    Title: ZDB.Title,
                    DefaultSortingLocale: ZDB.DefaultSortingLocale,
                    UUID: ZDB.UUID,
                    CreationDate: ZDB.CreationDate,
                } as ResolvedV3LibraryData;
            } else {
                this.mdxHeadData = {
                    GeneratedByEngineVersion: coerceNumber(ZDB.GeneratedByEngineVersion),
                    RequiredEngineVersion: coerceNumber(ZDB.RequiredEngineVersion),
                    ContentType: ZDB.ContentType,
                    RegisterBy: ZDB.RegisterBy,
                    Description: ZDB.Description,
                    Title: ZDB.Title,
                    DefaultSortingLocale: ZDB.DefaultSortingLocale,
                    UUID: ZDB.UUID,
                    CreationDate: ZDB.CreationDate,
                    Compact: coerceBoolean(ZDB.Compact),
                    DataSourceFormat: ZDB.DataSourceFormat,
                    StyleSheet: ZDB.StyleSheet,
                } as ResolvedV3Dictionary;
            }
        } else if (Dictionary) {
            //v1 v2 mdx
            this.mdxHeadData = {
                GeneratedByEngineVersion: coerceNumber(Dictionary.GeneratedByEngineVersion),
                RequiredEngineVersion: coerceNumber(Dictionary.RequiredEngineVersion),
                Format: Dictionary.Format,
                KeyCaseSensitive: coerceBoolean(Dictionary.KeyCaseSensitive),
                StripKey: coerceBoolean(Dictionary.StripKey),
                Encrypted: Dictionary.Encrypted === 'None' ? 0 : coerceNumber(Dictionary.Encrypted),
                RegisterBy: Dictionary.RegisterBy,
                Description: Dictionary.Description,
                Title: Dictionary.Title,
                Encoding: Dictionary.Encoding,
                CreationDate: Dictionary.CreationDate,
                Compact: coerceBoolean(Dictionary.Compact),
                Compat: coerceBoolean(Dictionary.Compat),
                Left2Right: coerceBoolean(Dictionary.Left2Right),
                DataSourceFormat: Dictionary.DataSourceFormat,
                StyleSheet: Dictionary.StyleSheet,
                RegCode: Dictionary.RegCode,
            };
        } else if (Library_Data) {
            //v1 v2 mdd
            this.mddHeadData = {
                GeneratedByEngineVersion: coerceNumber(Library_Data.GeneratedByEngineVersion),
                RequiredEngineVersion: coerceNumber(Library_Data.RequiredEngineVersion),
                Format: Library_Data.Format,
                KeyCaseSensitive: coerceBoolean(Library_Data.KeyCaseSensitive),

                StripKey: coerceBoolean(Library_Data.StripKey),
                Encrypted: coerceNumber(Library_Data.Encrypted),
                RegisterBy: Library_Data.RegisterBy,
                Description: Library_Data.Description,
                Title: Library_Data.Title,
                Encoding: Library_Data.Encoding,
                CreationDate: Library_Data.CreationDate,
            };
        }
        let data = this.mdxHeadData || this.mddHeadData;
        this.scan = ScanBuilder.build(data, this.read.bind(this));

        if (this.mdxHeadData) {
            this.StyleSheet = getGlobalStyle(this.mdxHeadData.StyleSheet);
        }
        let buffer = await this.read(len + start, 4);
        let scan = this.scan.set(buffer);
        if (!checksumAdler32(input, scan.readUInt32LE())) {
            throw new Error(`头校验失败`);
        }
        return len + 4;
    }

    read(offset: number, len: number) {
        if (!this.filePromise) {
            this.filePromise = new Promise((resolve) => {
                fs.open(this.file, 'r', (err, fd) => {
                    if (err) throw err;
                    resolve(fd);
                });
            });
        }
        return this.filePromise.then(
            (fd) =>
                new Promise<Buffer>((resolve) =>
                    fs.read(fd, Buffer.alloc(len), 0, len, offset, (err, bytesRead, buffer) => {
                        if (err) throw err;
                        resolve(buffer);
                    })
                )
        );
    }
}
