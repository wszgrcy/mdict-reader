export function debugList(buffer: Buffer | Uint8Array|number[]) {
    console.log([...buffer].map((item) => item.toString(16).padStart(2, '0').toUpperCase()).join(' '), '长度', buffer.length);
}
export function debugNumber(value: number) {
    console.log(value.toString(16).toUpperCase());
}
