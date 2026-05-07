import { Scan } from './Scan';

export class BlockScanCache {
    private list: { offset: number; scan: Promise<Scan> }[] = [];
    add(offset: number, scan: Promise<Scan>) {
        if (this.list.length > 5) {
            this.list.shift();
        }
        this.list.push({
            offset,
            scan: scan,
        });
    }
    async get(offset: number) {
        let index = this.list.findIndex((item) => item.offset === offset);
        let item = this.list[index];
        this.list.splice(index, 1);
        this.list.push(item);
        const scan = await item.scan;
        scan.offset = 0;
        return scan;
    }
    has(offset: number) {
        return !!this.list.find((item) => item.offset === offset);
    }
}
