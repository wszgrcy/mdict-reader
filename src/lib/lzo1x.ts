/*
 * minilzo-js
 * JavaScript port of minilzo by Alistair Braidwood
 *
 *
 * This library is free software; you can redistribute it and/or
 *  modify it under the terms of the GNU General Public License as
 *  published by the Free Software Foundation; either version 2 of
 *  the License, or (at your option) any later version.
 *
 * You should have received a copy of the GNU General Public License
 *  along with the minilzo-js library; see the file COPYING.
 *  If not, write to the Free Software Foundation, Inc.,
 *  51 Franklin Street, Fifth Floor, Boston, MA 02110-1301, USA.
 */

/*
 * original minilzo.c by:
 *
 * Markus F.X.J. Oberhumer
 * <markus@oberhumer.com>
 * http://www.oberhumer.com/opensource/lzo/
 */

/*
 * NOTE:
 *   the full LZO package can be found at
 *   http://www.oberhumer.com/opensource/lzo/
 */

export let lzo = (function () {
    function _lzo1x() {
    }

    _lzo1x.prototype = {
        blockSize: 4096,

        OK: 0,
        INPUT_OVERRUN: -4,
        OUTPUT_OVERRUN: -5,
        LOOKBEHIND_OVERRUN: -6,
        EOF_FOUND: -999,

        buf: null,
        buf32: null,

        out: null,
        out32: null,
        cbl: 0,
        ip_end: 0,
        op_end: 0,
        t: 0,

        ip: 0,
        op: 0,
        m_pos: 0,

        skipToFirstLiteralFun: false,

        extendBuffer: function () {
            let newBuffer = new Uint8Array(this.cbl + this.blockSize);
            newBuffer.set(this.out);
            this.out = newBuffer;
            this.out32 = new Uint32Array(this.out.buffer);
            this.state.outputBuffer = this.out;
            this.cbl = this.out.length;
        },

        match_next: function () {
            // if (op_end - op < t) return OUTPUT_OVERRUN;
            // if (ip_end - ip < t+3) return INPUT_OVERRUN;

            while (this.op + 3 > this.cbl) {
                this.extendBuffer();
            }

            this.out[this.op++] = this.buf[this.ip++];
            if (this.t > 1) {
                this.out[this.op++] = this.buf[this.ip++];
                if (this.t > 2) {
                    this.out[this.op++] = this.buf[this.ip++];
                }
            }

            this.t = this.buf[this.ip++];
        },

        match_done: function () {
            this.t = this.buf[this.ip - 2] & 3;
            return this.t;
        },

        copy_match: function () {
            this.t += 2;
            while (this.op + this.t > this.cbl) {
                this.extendBuffer();
            }

            if (this.t > 4 && this.op % 4 === this.m_pos % 4) {
                while (this.op % 4 > 0) {
                    this.out[this.op++] = this.out[this.m_pos++];
                    this.t--;
                }

                while (this.t > 4) {
                    this.out32[0 | (this.op / 4)] = this.out32[0 | (this.m_pos / 4)];
                    this.op += 4;
                    this.m_pos += 4;
                    this.t -= 4;
                }
            }

            do {
                this.out[this.op++] = this.out[this.m_pos++];
            } while (--this.t > 0);
        },

        copy_from_buf: function () {
            while (this.op + this.t > this.cbl) {
                this.extendBuffer();
            }

            if (this.t > 4 && this.op % 4 === this.ip % 4) {
                while (this.op % 4 > 0) {
                    this.out[this.op++] = this.buf[this.ip++];
                    this.t--;
                }

                while (this.t > 4) {
                    this.out32[0 | (this.op / 4)] = this.buf32[0 | (this.ip / 4)];
                    this.op += 4;
                    this.ip += 4;
                    this.t -= 4;
                }
            }

            do {
                this.out[this.op++] = this.buf[this.ip++];
            } while (--this.t > 0);
        },

        match: function () {
            for (; ;) {
                if (this.t >= 64) {

                    this.m_pos = this.op - 1;
                    this.m_pos -= (this.t >> 2) & 7;
                    this.m_pos -= this.buf[this.ip++] << 3;
                    this.t = (this.t >> 5) - 1;

                    // if ( m_pos < out || m_pos >= op) return LOOKBEHIND_OVERRUN;
                    // if (op_end - op < t+3-1) return OUTPUT_OVERRUN;

                    this.copy_match();

                    if (this.match_done() === 0) {
                        break;
                    } else {
                        this.match_next();
                        continue;
                    }

                } else if (this.t >= 32) {
                    this.t &= 31;
                    if (this.t === 0) {
                        while (this.buf[this.ip] === 0) {
                            this.t += 255;
                            this.ip++;
                            // if (t > -511) return OUTPUT_OVERRUN;
                            // if (ip_end - ip < 1) return INPUT_OVERRUN;
                        }
                        this.t += 31 + this.buf[this.ip++];
                        // if (ip_end - ip < 2) return INPUT_OVERRUN;
                    }

                    this.m_pos = this.op - 1;
                    this.m_pos -= (this.buf[this.ip] >> 2) + (this.buf[this.ip + 1] << 6);

                    this.ip += 2;

                } else if (this.t >= 16) {
                    this.m_pos = this.op;
                    this.m_pos -= (this.t & 8) << 11;

                    this.t &= 7;
                    if (this.t === 0) {
                        while (this.buf[this.ip] === 0) {
                            this.t += 255;
                            this.ip++;
                            // if (t > -511) return OUTPUT_OVERRUN;
                            // if (ip_end - ip < 1) return INPUT_OVERRUN;
                        }
                        this.t += 7 + this.buf[this.ip++];
                        // if (ip_end - ip < 2) return INPUT_OVERRUN;
                    }

                    this.m_pos -= (this.buf[this.ip] >> 2) + (this.buf[this.ip + 1] << 6);

                    this.ip += 2;
                    if (this.m_pos === this.op) {
                        this.state.outputBuffer = this.state.outputBuffer.subarray(0, this.op);
                        return this.EOF_FOUND;
                    }
                    this.m_pos -= 0x4000;

                } else {
                    this.m_pos = this.op - 1;
                    this.m_pos -= this.t >> 2;
                    this.m_pos -= this.buf[this.ip++] << 2;

                    // if (m_pos < out || m_pos >= op) return LOOKBEHIND_OVERRUN;
                    // if (op_end - op < 2) return OUTPUT_OVERRUN;
                    while (this.op + 2 > this.cbl) {
                        this.extendBuffer();
                    }
                    this.out[this.op++] = this.out[this.m_pos++];
                    this.out[this.op++] = this.out[this.m_pos];

                    if (this.match_done() === 0) {
                        break;
                    } else {
                        this.match_next();
                        continue;
                    }
                }

                // if (m_pos < out || m_pos >= op) return LOOKBEHIND_OVERRUN;
                // if (op_end - op < t+3-1) return OUTPUT_OVERRUN;

                this.copy_match();

                if (this.match_done() === 0) {
                    break;
                }

                this.match_next();
            }

            return this.OK;
        },

        decompress: function (state) {
            this.state = state;

            this.buf = this.state.inputBuffer;
            const buf_4b = new Uint8Array(this.buf.length + (4 - this.buf.length % 4));
            buf_4b.set(this.buf);
            this.buf32 = new Uint32Array(buf_4b.buffer);

            this.out = new Uint8Array(this.buf.length + (this.blockSize - this.buf.length % this.blockSize));
            this.out32 = new Uint32Array(this.out.buffer);
            this.cbl = this.out.length;
            this.state.outputBuffer = this.out;
            this.ip_end = this.buf.length;
            this.op_end = this.out.length;
            this.t = 0;

            this.ip = 0;
            this.op = 0;
            this.m_pos = 0;

            this.skipToFirstLiteralFun = false;

            let ret;
            // if (ip_end - ip < 1) return INPUT_OVERRUN;
            if (this.buf[this.ip] > 17) {
                this.t = this.buf[this.ip++] - 17;
                if (this.t < 4) {
                    this.match_next();
                    ret = this.match();
                    if (ret !== this.OK) {
                        return ret === this.EOF_FOUND ? this.OK : ret;
                    }

                } else {
                    // if (op_end - op < t) return OUTPUT_OVERRUN;
                    // if (ip_end - ip < t+3) return INPUT_OVERRUN;
                    this.copy_from_buf();
                    this.skipToFirstLiteralFun = true;
                }
            }

            for (; ;) {
                if (!this.skipToFirstLiteralFun) {
                    // if (ip_end - ip < 3) return INPUT_OVERRUN;
                    this.t = this.buf[this.ip++];

                    if (this.t >= 16) {
                        ret = this.match();
                        if (ret !== this.OK) {
                            return ret === this.EOF_FOUND ? this.OK : ret;
                        }
                        continue;
                    }

                    if (this.t === 0) {
                        while (this.buf[this.ip] === 0) {
                            this.t += 255;
                            this.ip++;
                            // if (t > 511) return INPUT_OVERRUN;
                            // if (ip_end - ip < 1) return INPUT_OVERRUN;
                        }
                        this.t += 15 + this.buf[this.ip++];
                    }
                    // if (op_end - op < t+3) return OUTPUT_OVERRUN;
                    // if (ip_end - ip < t+6) return INPUT_OVERRUN;

                    this.t += 3;
                    this.copy_from_buf();
                } else {
                    this.skipToFirstLiteralFun = false;
                }

                this.t = this.buf[this.ip++];
                if (this.t < 16) {
                    this.m_pos = this.op - (1 + 0x0800);
                    this.m_pos -= this.t >> 2;
                    this.m_pos -= this.buf[this.ip++] << 2;

                    // if ( m_pos <  out || m_pos >= op) return LOOKBEHIND_OVERRUN;
                    // if (op_end - op < 3) return OUTPUT_OVERRUN;
                    while (this.op + 3 > this.cbl) {
                        this.extendBuffer();
                    }
                    this.out[this.op++] = this.out[this.m_pos++];
                    this.out[this.op++] = this.out[this.m_pos++];
                    this.out[this.op++] = this.out[this.m_pos];

                    if (this.match_done() === 0) {
                        continue;
                    } else {
                        this.match_next();
                    }
                }

                ret = this.match();
                if (ret !== this.OK) {
                    return ret === this.EOF_FOUND ? this.OK : ret;
                }
            }

            return this.OK;
        },

     

     
    };

    let instance = new _lzo1x();

    return {
        decompress: state => instance.decompress(state)
    };
})();