const net = require('net');
const { DesyncEngine } = require('./desync');

class Socks5Proxy {
  constructor(port = 10801, host = '127.0.0.1', engine = null) {
    this.port = port;
    this.host = host;
    this.engine = engine || new DesyncEngine('split-sni-2');
    this.server = null;
    this.connectionsCount = 0;
    this.bytesBypassed = 0;
  }

  start() {
    return new Promise((resolve, reject) => {
      this.server = net.createServer((clientSocket) => {
        this.handleClient(clientSocket);
      });

      this.server.on('error', (err) => {
        reject(err);
      });

      this.server.listen(this.port, this.host, () => {
        console.log(`[DPI-Auto-Desync] SOCKS5 Proxy listening on ${this.host}:${this.port}`);
        console.log(`[DPI-Auto-Desync] Active Desync Profile: ${this.engine.getStrategy().name}`);
        resolve({ port: this.port, host: this.host });
      });
    });
  }

  stop() {
    return new Promise((resolve) => {
      if (!this.server) return resolve();
      this.server.close(() => resolve());
    });
  }

  handleClient(clientSocket) {
    this.connectionsCount += 1;
    let stage = 0; // 0: auth handshake, 1: connect request, 2: piping

    clientSocket.once('data', (data) => {
      // Step 1: Greeting
      if (data[0] !== 0x05) {
        clientSocket.end();
        return;
      }
      // Respond: SOCKS5, No Authentication Required (0x00)
      clientSocket.write(Buffer.from([0x05, 0x00]));

      // Step 2: Request
      clientSocket.once('data', (reqData) => {
        if (reqData[0] !== 0x05 || reqData[1] !== 0x01) {
          // Only CONNECT cmd supported (0x01)
          clientSocket.write(Buffer.from([0x05, 0x07, 0x00, 0x01, 0, 0, 0, 0, 0, 0]));
          clientSocket.end();
          return;
        }

        const atyp = reqData[3];
        let targetHost = '';
        let targetPort = 0;
        let offset = 4;

        if (atyp === 0x01) {
          // IPv4
          targetHost = `${reqData[4]}.${reqData[5]}.${reqData[6]}.${reqData[7]}`;
          offset = 8;
        } else if (atyp === 0x03) {
          // Domain name
          const domainLen = reqData[4];
          targetHost = reqData.subarray(5, 5 + domainLen).toString('ascii');
          offset = 5 + domainLen;
        } else if (atyp === 0x04) {
          // IPv6
          clientSocket.write(Buffer.from([0x05, 0x08, 0x00, 0x01, 0, 0, 0, 0, 0, 0]));
          clientSocket.end();
          return;
        }

        targetPort = reqData.readUInt16BE(offset);

        // Connect to remote target
        const remoteSocket = net.connect(targetPort, targetHost, () => {
          // SOCKS5 success reply (REP = 0x00)
          clientSocket.write(Buffer.from([0x05, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0]));

          let isFirstOutboundPacket = true;

          // Outbound (Client -> Remote) with Desync
          clientSocket.on('data', (chunk) => {
            if (isFirstOutboundPacket) {
              isFirstOutboundPacket = false;
              // Apply bypass transformation on ClientHello or initial HTTP payload
              const transformed = this.engine.transformPayload(chunk);
              for (const t of transformed) {
                remoteSocket.write(t.data);
                this.bytesBypassed += t.data.length;
              }
            } else {
              remoteSocket.write(chunk);
              this.bytesBypassed += chunk.length;
            }
          });

          // Inbound (Remote -> Client)
          remoteSocket.on('data', (chunk) => {
            clientSocket.write(chunk);
          });
        });

        remoteSocket.on('error', (err) => {
          clientSocket.destroy();
        });

        clientSocket.on('error', () => {
          remoteSocket.destroy();
        });

        clientSocket.on('close', () => {
          remoteSocket.end();
        });

        remoteSocket.on('close', () => {
          clientSocket.end();
        });
      });
    });
  }
}

module.exports = {
  Socks5Proxy
};
