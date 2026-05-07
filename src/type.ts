export interface WordIndexItem {
    word: string;
    offset: number;
    /** 最后一个没有索引,需要读到这个块的最后 */
    size?: number;
}

export interface MDictHeadSectionRawData {
    /** mdx */
    Dictionary?: Dictionary;
    /** mdd */
    Library_Data?: LibraryData;
    ZDB?: V3Dictionary | V3LibraryData;
}

interface Dictionary {
    GeneratedByEngineVersion: string;
    RequiredEngineVersion: string;
    Format: string;
    KeyCaseSensitive: string;
    StripKey: string;
    Encrypted: string;
    RegisterBy: string;
    Description: string;
    Title: string;
    Encoding: string;
    CreationDate: string;
    Compact: string;
    Compat: string;
    Left2Right: string;
    DataSourceFormat: string;
    StyleSheet: string;
    RegCode: string;
}

export interface ResolvedDictionary {
    GeneratedByEngineVersion: number;
    RequiredEngineVersion: number;
    Format: string;
    KeyCaseSensitive: boolean;
    StripKey: boolean;
    Encrypted: number;
    RegisterBy: string;
    Description: string;
    Title: string;
    Encoding: string;
    CreationDate: string;
    Compact: boolean;
    Compat: boolean;
    Left2Right: boolean;
    DataSourceFormat: string;
    StyleSheet: string;
    RegCode: string;
}

interface LibraryData {
    GeneratedByEngineVersion: string;
    RequiredEngineVersion: string;
    Format: string;
    KeyCaseSensitive: string;
    StripKey: string;
    Encrypted: string;
    RegisterBy: string;
    Description: string;
    Title: string;
    Encoding: string;
    CreationDate: string;
}
/** mdd使用 */
export interface ResolvedLibraryData {
    GeneratedByEngineVersion: number;
    RequiredEngineVersion: number;
    Format: string;
    KeyCaseSensitive: boolean;
    StripKey: boolean;
    Encrypted: number;
    RegisterBy: string;
    Description: string;
    Title: string;
    Encoding: string;
    CreationDate: string;
}

export interface Keyword {
    /** 第一个 key block 数量  */
    blockLength: number;
    /** 第二个值 数量 */
    num_entries: number;
    /** 第三个 v2专用 解压缩后的长度 */
    key_index_decomp_len?: number;
    /** 第四个 block info 长度 未解压的 */
    key_index_comp_len: number;
    /**
     * 第五个 ? 所有的key block长度?
     */
    key_blocks_len: number;
    /** 所有值的字节长度 v2是44 */
    len: number;
}

export interface keyIndexItem {
    num_entries: number;
    first_word: string;
    last_word: string;
    comp_size: number;
    decomp_size: number;
    offset: number;
    index: number;
}
interface V3Dictionary {
    GeneratedByEngineVersion: string;
    RequiredEngineVersion: string;
    ContentType: 'Html';
    RegisterBy: string;
    Description: string;
    Title: string;
    DefaultSortingLocale: string;
    UUID: string;
    CreationDate: string;
    Compact: string;
    DataSourceFormat: string;
    StyleSheet: string;
}

export interface ResolvedV3Dictionary {
    GeneratedByEngineVersion: number;
    RequiredEngineVersion: number;
    ContentType: 'Html';
    RegisterBy: string;
    Description: string;
    Title: string;
    DefaultSortingLocale: string;
    UUID: string;
    CreationDate: string;
    Compact: boolean;
    DataSourceFormat: string;
    StyleSheet: string;
}
interface V3LibraryData {
    GeneratedByEngineVersion: string;
    RequiredEngineVersion: string;
    ContentType: 'Binary';
    RegisterBy: string;
    Description: string;
    Title: string;
    DefaultSortingLocale: string;
    UUID: string;
    CreationDate: string;
}
export interface ResolvedV3LibraryData {
    GeneratedByEngineVersion: number;
    RequiredEngineVersion: number;
    ContentType: 'Binary';
    RegisterBy: string;
    Description: string;
    Title: string;
    DefaultSortingLocale: string;
    UUID: string;
    CreationDate: string;
}
export type DataBlockItem = { offset: number; decompSize: number; compSize: number; decompOffset: number };
export interface V3ResolvedBlock {
    blockType: number;
    dataBlockList?: DataBlockItem[];
    blockInfo?: Record<string, any>;
    end?: number;
}
export interface RecordBlockSummary {
    /** Record Blocks 数量  1*/
    num_blocks: number;
    /** Entries 数量  2*/
    num_entries: number;
    /** 索引字节树 3 */
    index_len: number;
    /** Record Blocks字节数 4*/
    blocks_len: number;
    // extra field
    len: number;
    /** Record Block起始点 */
    block_pos: number;
}
export type ReadWord = (input: WordIndexItem) => Promise<string>;
export type ReadBufferAsset = (input: WordIndexItem) => Promise<Buffer>;
export interface ParsedResult {
    keyIndexList: keyIndexItem[];
    keyBlock: () => AsyncGenerator<WordIndexItem>;
    readWord: ReadWord;
    readBufferAsset: ReadBufferAsset;
}

export interface PassCode {
    regCode: string;
    userId: string;
}

export interface BlockIndexItem {
    compOffset: number;
    compSize: number;
    decompOffset: number;
    decompSize: number;
}
/** v3的块信息 */
export interface V3RecordDataInfo {
    RecordData: {
        encoding: string;
        recordCount: string;
    };
}
export interface V3RecordIndexInfo {
    RecordIndex: {
        encoding: string;
        recordCount: string;
    };
}
export interface V3KeyDataInfo {
    KeyData: {
        encoding: string;
        recordCount: string;
        locale: string;
    };
}
export interface V3KeyBlockIndexInfo {
    KeyBlockIndex: {
        encoding: string;
        blockCount: string;
        locale: string;
    };
}
