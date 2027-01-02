# Coding style

## Incrementing

Use `this.thing += 1`, not `++`.

## Async work in MobX stores

Stores change their state in flows, not in `async` methods with `runInAction`. Wait with `yield* mobxFlow(promise)`, which
keeps the result's type.

Stores also catch their own errors, so that components can react to them. Each operation has its own `AsyncState`, since
several can run at once:

```ts
export class SavedListStore {
  @observableRef accessor lists: SavedList[] = [];
  readonly asyncStates = { load: new AsyncState() };

  load(): Promise<Outcome<void>> {
    return this.asyncStates.load.run(() => flowResult(this.fetchLists()));
  }

  @flow private *fetchLists() {
    this.lists = yield* mobxFlow(this.library.listSavedLists());
  }
}
```

- Only public methods catch. When an operation includes another, it calls the private flow, so a failure belongs to the
  operation that was asked for.
- Components show `asyncStates.load.isLoading` and `asyncStates.load.error`, usually with `LoadStatus` or `ErrorAlert`.
- Public methods never reject. A caller with something left to do, such as closing a dialog, checks the outcome's `isOk`.
- A page that uses a shared store clears its actions' errors on the way out, with `useClearedErrors`.

`useReportedAction` shows a notification instead. It's for work outside stores, such as a small button in a list row,
and for failures that can come after the component is gone.

## Dependencies in unit tests

Don't use a container in unit tests. Pass the dependencies to the constructor, either real ones or fakes with the same
interface, so that a test shows what its class needs, and the compiler checks it:

```ts
const http = new FakeHttp();
const fetcher = new FeedFetcher(http, new FeedParser());
```

The exception is a test of the container's setup itself, such as `tauri-providers.test.ts`.

Keep logic out of providers' factories. Put it in a class or function that the factory calls, so that tests can use it
too.
