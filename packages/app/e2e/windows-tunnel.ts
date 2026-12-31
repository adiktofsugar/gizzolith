import { spawn } from "node:child_process";
import { createServer, type Socket } from "node:net";

const FORWARD_SCRIPT = `
  const [port] = process.argv.slice(1);
  const socket = require("node:net").connect(Number(port), "127.0.0.1");
  process.stdin.pipe(socket).pipe(process.stdout);
  socket.on("error", () => process.exit(1));
  socket.on("close", () => process.exit(0));
`;

/**
 * Makes a port on Windows reachable from WSL, whose default networking only works the other way around.
 * Each connection goes through its own Node process on Windows.
 *
 * The ports have to differ. WSL also listens on Windows to any port that's open here, so the tunnel would take the
 * app's port and connect to itself.
 */
export function openWindowsTunnel(windowsPort: number, localPort: number): Promise<void> {
  function forward(connection: Socket): void {
    const windowsSide = spawn("node.exe", ["-e", FORWARD_SCRIPT, String(windowsPort)], { stdio: ["pipe", "pipe", "inherit"] });
    connection.pipe(windowsSide.stdin);
    windowsSide.stdout.pipe(connection);
    connection.on("error", () => windowsSide.kill());
    windowsSide.stdin.on("error", () => connection.destroy());
    windowsSide.on("exit", () => connection.destroy());
  }

  const server = createServer(forward);
  // Tests shouldn't wait for it to close.
  server.unref();
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(localPort, "127.0.0.1", resolve);
  });
}
