import { readMdict } from './util';

describe('v1测试', () => {
    it('v1.mdx', async () => {
        let result = await readMdict('v1.mdx');
        let list = await result.loadList();
        expect(list.length).toBeGreaterThan(1);
        let str = await result.getDefinition(list[0]);
        expect(str).toBeTruthy();
    });
});
