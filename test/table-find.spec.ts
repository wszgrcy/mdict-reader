import { createRecordBlockTable } from '../src/util';

describe('table-find', () => {
    it('算法查找', () => {
        let table = createRecordBlockTable();
        table.alloc(11);
        table.put(0, 0);
        table.put(10, 10);
        table.put(20, 20);
        table.put(30, 30);
        table.put(40, 40);
        table.put(50, 50);
        table.put(60, 60);
        table.put(70, 70);
        table.put(80, 80);
        table.put(90, 90);
        table.put(100, 100);
        for (let i = 0; i < 10; i++) {
            let result = table.find(i * 10);
            expect(result?.block_no).toBe(i)
        }
    });
});
