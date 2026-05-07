import { readMdict } from './util';
import * as fs from 'fs-extra';
import * as path from 'path';
import { fileTypeFromBuffer } from "file-type";
// 专门用来测试字典的
xdescribe('第三方字典测试', () => {
    jasmine.DEFAULT_TIMEOUT_INTERVAL = 5000 * 1000;
    xit('汉典.mdx', async () => {
        let result = await readMdict('汉典.mdx');
        let list = await result.loadList();
        expect(list.length).toBeGreaterThan(1);
        let str = await result.getDefinition(list[10000]);
        expect(str).toBeTruthy();
    });
    xit('汉典.mdd', async () => {
        let result = await readMdict('汉典.mdd');
        let list = await result.loadList();
        expect(list.length).toBeGreaterThan(1);
        // list = await result.loadList();
        for (const item of list) {
            expect(item.size || 0).toBeGreaterThanOrEqual(0);
            expect(item.offset).toBeGreaterThanOrEqual(0);
        }
        // 用于看看读取所有资源是否成功
        let assetList = await result.getMddAssets();

        let typeList: string[] = [];
        let bufferLengthList: number[] = [];
        let i = 0;
        let lista = [];
        // for await (const buffer of assetList) {
        //     // bufferLengthList.push(buffer.length);
        //     // let type = await new Promise<string>((resolve, reject) => {
        //     //     magic.detect(buffer, (err, result) => {
        //     //         if (err) {
        //     //             return reject(err);
        //     //         }
        //     //         resolve(result as string);
        //     //     });
        //     // });
        //     // typeList.push(type);
        //     lista.push(fs.promises.writeFile(path.join(process.cwd(), 'temp1', i + '.data'), buffer));
        //     i++;
        //     if (lista.length > 50) {
        //         await Promise.all(lista);
        //         lista = [];
        //     }
        // }
        let wordGenerator = result.load();
        let pendList: Promise<{ name: string; message: string } | undefined>[] = [];
        let sum = 0;
        let waitingWrite = async () => {
            let result = (await Promise.all(pendList)).filter(Boolean);
            if (result.length) {
                throw new Error(result.map((item) => `文件[${item!.name}]写入失败,${item?.message}`).join('\n'));
            } else {
                sum += pendList.length;
            }
            pendList = [];
        };
        async function tryToCreate(filePath: string, buffer) {
            if (!fs.existsSync(path.dirname(filePath))) {
                await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
            }
            return fs.promises.writeFile(filePath, buffer);
        }
        for await (const item of wordGenerator) {
            let filePath = path.resolve(path.join(process.cwd(), 'temp1'), path.relative('/', item.word));
            pendList.push(
                result.getMddAsset(item).then((buffer) => {
                    // if (buffer.length>100000) {
                    //     console.log(buffer.length,item.word);
                    //     throw new Error("出错");

                    // }
                    // console.log(buffer.length,item.word);

                    return tryToCreate(filePath, buffer)
                        .then(() => undefined)
                        .catch((reason) => ({ name: item.word, message: reason }));
                }),
            );

            if (pendList.length >= 20) {
                await waitingWrite();
                // console.log('写入完一批');
            }
        }

        // // expect(typeList).toBeGreaterThan(0);
        // expect(bufferLengthList).toBeGreaterThan(0);
        // // 就是验证下是不是文件不同,防止出现读取相同的文件
        // expect(bufferLengthList[0] !== bufferLengthList[1] || bufferLengthList[1] !== bufferLengthList[2]).toBeGreaterThan(0);
        // for (const item of list) {
        //     let name = path.resolve(process.cwd(), 'test/data', path.relative('/', item.word));
        //     let buffer = await result.getMddAsset(item);
        //     fs.ensureDirSync(path.dirname(name))
        //     fs.writeFileSync(name, buffer);
        //     console.log(name);
        // }
    });
    xit('中国历代官制大辞典（修订版）.mdx', async () => {
        let result = await readMdict('中国历代官制大辞典（修订版）.mdx');
        let list = await result.loadList();
        expect(list.length).toBeGreaterThan(1);
        let str = await result.getDefinition(list[10000]);
        expect(str).toBeTruthy();
    });
    xit('中国历代官制大辞典（修订版）.mdd', async () => {
        let result = await readMdict('中国历代官制大辞典（修订版）.mdd');
        let list = await result.loadList();
        expect(list.length).toBeGreaterThan(1);
        // list = await result.loadList();
        for (const item of list) {
            expect(item.size || 0).toBeGreaterThanOrEqual(0);
            expect(item.offset).toBeGreaterThanOrEqual(0);
        }
        // 用于看看读取所有资源是否成功
        let assetList = await result.getMddAssets();
        let typeList: string[] = [];
        let bufferLengthList: number[] = [];

        for await (const buffer of assetList) {
            bufferLengthList.push(buffer.length);
            let type = await fileTypeFromBuffer(buffer)
            typeList.push(type?.mime??'');
        }
        // expect(typeList).toBeGreaterThan(0);
        expect(bufferLengthList.length).toBeGreaterThan(0);
        // 就是验证下是不是文件不同,防止出现读取相同的文件
        expect(bufferLengthList[0] !== bufferLengthList[1] || bufferLengthList[1] !== bufferLengthList[2]).toBeGreaterThan(0);
        for (const item of list) {
            let name = path.resolve(process.cwd(), 'test/data', path.relative('/', item.word));
            let buffer = await result.getMddAsset(item);
            fs.ensureDirSync(path.dirname(name));
            fs.writeFileSync(name, buffer);
            // console.log(name);
        }
    });
    xit('现代汉语分类大词典.mdx(优化读取性能)', async () => {
        let result = await readMdict('现代汉语分类大词典.mdx');
        let list = await result.loadList();
        expect(list.length).toBeGreaterThan(1);
        let allList: any[] = [];
        performance.mark('1');
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            let str = await result.getDefinition(list[i]);
            allList.push({
                name: item.word,
                content: str,
            });
        }
        expect(performance.measure('1').duration).toBeLessThan(20_000);
    });
    xit('test.mdd', async () => {
        let result = await readMdict('test.mdd', { regCode: 'AC9FBD07CDB20746AC73CF81296F257B', userId: 'test@test.com' });
        let list = await result.loadList();
        expect(list.length).toBeGreaterThan(1);
        // list = await result.loadList();
        for (const item of list) {
            expect(item.size || 0).toBeGreaterThanOrEqual(0);
            expect(item.offset).toBeGreaterThanOrEqual(0);
        }
        // 用于看看读取所有资源是否成功
        let assetList = await result.getMddAssets();
        let typeList: string[] = [];
        let bufferLengthList: number[] = [];

        for await (const buffer of assetList) {
            bufferLengthList.push(buffer.length);
            let type =await fileTypeFromBuffer(buffer);
            typeList.push(type?.mime??'');
        }
        // expect(typeList).toBeGreaterThan(0);
        expect(bufferLengthList.length).toBeGreaterThan(0);
        // 就是验证下是不是文件不同,防止出现读取相同的文件
        expect(bufferLengthList[0] !== bufferLengthList[1] || bufferLengthList[1] !== bufferLengthList[2]).toBeGreaterThan(0);
        for (const item of list) {
            let name = path.resolve(process.cwd(), 'test/data', path.relative('/', item.word));
            let buffer = await result.getMddAsset(item);
            fs.ensureDirSync(path.dirname(name));
            fs.writeFileSync(name, buffer);
            // console.log(name);
        }
    });
    xit('test.mdx', async () => {
        let result = await readMdict('test.mdx', { regCode: 'AC9FBD07CDB20746AC73CF81296F257B', userId: 'test@test.com' });
        let list = await result.loadList();
        expect(list.length).toBeGreaterThan(1);
        let allList: any[] = [];
        performance.mark('1');
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            let str = await result.getDefinition(list[i]);
            allList.push({
                name: item.word,
                content: str,
            });
        }
        expect(performance.measure('1').duration).toBeLessThan(20_000);
    });
    xit('千篇汉语词典2021.mdx', async () => {
        console.log('开始测试');

        let result = await readMdict('千篇汉语词典2021.mdx');
        let list = await result.loadList();
        let time1 = Date.now();
        let last;
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            last = await result.getDefinition(item);
            if (i % 1001 === 1000) {
                let time2 = Date.now();
                console.log((time2 - time1) / 1000, i);
                time1 = time2;
            }
        }
        // last = await result.getDefinition(list[list.length-1]);

        console.log('测试完成');
        // expect(list.length).toBeGreaterThan(1);

        // let mdd = await readMdict('千篇汉语词典2021.mdd');
        // let mddList = await mdd.loadList();

        // expect(mddList.length).toBeGreaterThan(1);

        // for (const item of mddList) {
        //     let name = path.resolve(process.cwd(), 'test/data', path.relative('/', item.word));
        //     let buffer = await mdd.getMddAsset(item);
        //     fs.ensureDirSync(path.dirname(name));
        //     fs.writeFileSync(name, buffer);
        //     // console.log(name);
        // }
        // let allList = [];
        // performance.mark('1');
        // for (let i = 0; i < list.length; i++) {
        //     const item = list[i];
        //     let str = await result.getDefinition(list[i]);
        //     allList.push({
        //         name: item.word,
        //         content: str,
        //     });
        // }
        // expect(performance.measure('1').duration).toBeLessThan(20_000);
    });
    xit('现代汉语词典.mdx', async () => {
        console.log('开始测试');

        let result = await readMdict('现代汉语词典.mdx');
        let list = await result.loadList();
        let time1 = Date.now();
        let last;
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            last = await result.getDefinition(item);
            if (i % 1001 === 1000) {
                let time2 = Date.now();
                console.log((time2 - time1) / 1000, i);
                time1 = time2;
            }
        }
        console.log('测试完成');
    });
    xit('现汉汉语倒序词典.mdx', async () => {
        console.log('开始测试');

        let result = await readMdict('现汉汉语倒序词典.mdx');
        let list = await result.loadList();
        let time1 = Date.now();
        let last;
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            last = await result.getDefinition(item);
            if (i % 1001 === 1000) {
                let time2 = Date.now();
                console.log((time2 - time1) / 1000, i);
                time1 = time2;
            }
        }
        console.log('测试完成');
    });
});
