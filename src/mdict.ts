import { parseRes } from './util';
import { MDictParser } from './mdict-parser';
import { PassCode, WordIndexItem } from './type';

export class Mdict extends MDictParser {
    private cacheKeyObject: Promise<Record<string, WordIndexItem>>;
    constructor(file: string, passCode: PassCode) {
        super(file, passCode);
    }

    public static async build(file: string, passCode?: PassCode): Promise<Mdict> {
        const instance = new Mdict(file, passCode);
        await instance.init();
        return instance;
    }

    /**
     * Following link to find actual definition of keyword.
     * @param definition maybe starts with "@@@LINK=" which links to another keyword
     * @return resolved actual definition
     */
    private async redirects(definition: string) {
        if (definition.substring(0, 8) !== '@@@LINK=') {
            return definition;
        }
        const name = definition.substring(8);
        if (!this.cacheKeyObject) {
            await this.loadList();
        }
        let result = (await this.cacheKeyObject)[name];

        if (result) {
            return await this.getDefinition(result);
        }
        return '';
    }

    /**
     * Find word definition for given keyinfo object.
     * @return Q.Promise<resolved> | never> | never> promise object which will resolve to definition in text. Link to other keyword is followed to get actual definition.
     * @param offset
     */
    public getDefinition(input: WordIndexItem): Promise<string> {
        return this.readWord(input).then((definition: string) => {
            // ?添加样式表,不清楚啥意思
            if (this.StyleSheet.length) definition = parseRes(definition, this.StyleSheet);
            // 重定向返回
            return this.redirects(definition);
        });
    }
    /** 返回一个一部迭代器,然后可以一个一个获取 */
    public load() {
        return this.KEY_BLOCK();
    }
    /** 
     * 可以直接获取key索引列表,也用来获取定义时候加速缓存使用
     **/
    async loadList() {
        let generator = this.load();
        if (!this.cacheKeyObject) {
            this.cacheKeyObject = new Promise(async (resolve) => {
                let object: Record<string, WordIndexItem> = {};
                for await (const item of generator) {
                    object[item.word] = item;
                }
                resolve(object);
            });
        }
        return Object.values(await this.cacheKeyObject);
    }
    async getMddAsset(input: WordIndexItem) {
        return this.readBufferAsset(input);
    }
    /**
     * todo data很可能是大数据,那么就需要每次循环再进行计算处理,防止一次性缓存过多
     */
    async *getMddAssets() {
        let wordList = this.KEY_BLOCK();
        for await (const item of wordList) {
            yield await this.readBufferAsset(item);
        }
    }
    /** 获得这个字典的内置信息 */
    public getDictInfo() {
        return {
            mdx: this.mdxHeadData,
            mdd: this.mddHeadData,
        };
    }
}
