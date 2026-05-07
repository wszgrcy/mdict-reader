import { fileTypeFromBuffer } from 'file-type';
import { readMdict } from './util';

describe('v3测试', () => {
    it('v3.mdx', async () => {
        let result = await readMdict('v3.mdx');
        let list = await result.loadList();
        expect(list.length).toBeGreaterThan(1);
        let str = await result.getDefinition(list[0]);
        expect(str).toBeTruthy();
    });
    it('v3-multi.mdx', async () => {
        let result = await readMdict('v3-multi.mdx');
        let list = await result.loadList();
        expect(list.length).toBe(10000);
        let str1 = await result.getDefinition(list[0]);
        expect(str1).toBeTruthy();
        let str2 = await result.getDefinition(list[1000]);
        expect(str2).toBeTruthy();
        expect(str1 === str2).toBeFalsy();
    });
    it('v3-pwd.mdx', async () => {
        let result = await readMdict('v3-pwd.mdx', { regCode: '110329A11399DA37258ACC56FA2E3195', userId: 'chen@123.com' });
        let list = await result.loadList();
        expect(list.length).toBeGreaterThan(1);
    });
    it('v3.mdd', async () => {
        let result = await readMdict('v3.mdd');
        let list = await result.loadList();
        expect(list.length).toBe(1);
        let buffer = await result.getMddAsset(list[0]);
        let type = await fileTypeFromBuffer(buffer);

        expect(type?.mime.startsWith('image')).toBeTruthy();
    });
});
