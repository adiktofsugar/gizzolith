# Coding style

## Incrementing

Use `this.thing += 1`, not `++`.

## Async work in MobX stores

Stores change their state in flows, not in `async` methods with `runInAction`. Wait with `yield* mobxFlow(promise)`, which
keeps the result's type.

Stores also catch their own errors, so that components can react to them. Each operation has its own `AsyncState`, since
several can run at once:

```ts
export class TagStore {
  @observableRef accessor tags: TagCount[] = [];
  readonly asyncStates = { load: new AsyncState() };

  load(): Promise<Outcome<void>> {
    return this.asyncStates.load.run(() => flowResult(this.fetchTags()));
  }

  @flow private *fetchTags() {
    this.tags = yield* mobxFlow(this.library.listTags());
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
