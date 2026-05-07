import { Mdict, PassCode, WordIndexItem } from '../src';
import * as path from 'path';
import * as fs from 'fs';
export async function readMdict(fileName: string, pwd?: PassCode) {
    let mdict = await Mdict.build(path.resolve(process.cwd(), 'test/fixture', fileName), pwd);
    return {
        load: () => mdict.load(),
        loadList: async () => {
            let list: WordIndexItem[] = [];
            let generator = mdict.load();
            for await (const item of generator) {
                list.push(item);
            }
            return list;
        },
        getDefinition: (input: WordIndexItem) => mdict.getDefinition(input),
        getMddAsset: (input: WordIndexItem) => mdict.getMddAsset(input),
        getMddAssets: () => mdict.getMddAssets(),
        getMddAssetsList: async () => {
            let list: Buffer[] = [];
            let generator = mdict.getMddAssets();
            for await (const item of generator) {
                list.push(item);
            }
            return list;
        },
    };
}
