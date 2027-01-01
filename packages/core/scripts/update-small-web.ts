import { parseArgs } from "node:util";
import { Container } from "@needle-di/core";
import { NodeHttpConfig } from "./NodeHttpFetcher.ts";
import { scriptProviders } from "./script-providers.ts";
import { SmallWebUpdater } from "./SmallWebUpdater.ts";

const { values: options } = parseArgs({ options: { "retry-unread": { type: "boolean", default: false } } });
const container = new Container();
container.bindAll(...scriptProviders);
container.bind({ provide: NodeHttpConfig, useValue: new NodeHttpConfig({ maxBodyBytes: 20_000_000 }) });
await container.get(SmallWebUpdater).update({ retryUnread: options["retry-unread"] });
