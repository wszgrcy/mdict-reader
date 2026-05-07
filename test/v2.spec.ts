import { fileTypeFromBuffer } from 'file-type';
import { readMdict } from './util';
describe('v2测试', () => {
    it('v2.mdx', async () => {
        let result = await readMdict('v2.mdx');
        let list = await result.loadList();
        expect(list.length).toBeGreaterThan(1);
        let str = await result.getDefinition(list[0]);
        expect(str).toBeTruthy();
    });
    it('v2-multi.mdx', async () => {
        let result = await readMdict('v2-multi.mdx');
        let list = await result.loadList();
        expect(list.length).toBe(10000);
        let str1 = await result.getDefinition(list[0]);
        expect(str1).toBeTruthy();
        let str2 = await result.getDefinition(list[1000]);
        expect(str2).toBeTruthy();
        expect(str1 === str2).toBeFalsy();
    });
    it('v2-pwd.mdx', async () => {
        // 只能强制破解,不能输入密码破解
        let result = await readMdict('v2-pwd.mdx');
        let list = await result.loadList();
        expect(list.length).toBeGreaterThan(1);
    });
    it('v2.mdd', async () => {
        let result = await readMdict('v2.mdd');
        let list = await result.loadList();
        expect(list.length).toBe(1);
        let buffer = await result.getMddAsset(list[0]);
        let type =await fileTypeFromBuffer(buffer)
        expect(type?.mime.startsWith('image')).toBeTruthy();
        let assetGeneratorList = await result.getMddAssets();
        let assetList: Buffer[] = [];
        for await (const item of assetGeneratorList) {
            assetList.push(item);
        }
        expect(assetList.length).toBe(1);
    });
});
