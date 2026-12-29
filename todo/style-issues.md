- stores should use flow rather than async/await with `runInAction`. We should have a helper to give types, like `const r = yield* mobxFlow(asyncThing())`
- don't use ++. We do `this.thing += 1`.
- we always handle async loading / errors. See [[#Handling async in mobx stores]].

## Handling async in mobx stores
```ts
this.loading = true;
try {
  const r = yield* mobxFlow(asyncThing());
  this.result = r;
} catch (e) {
  this.error = e;
} finally {
  this.loading = false;
}
```
If a store has many different loading states, we make an object, like this:
```ts
class MyStore {
  asyncStates = { thing1: { loading:false, error:null }, thing2: {loading:false, error:null} }
  *doThing() {
    this.asyncStates.thing1.loading = true;
    try {
      this.thing1 = yield* mobxFlow(asyncThing());
    } catch (e) {
      this.asyncStates.thing1.error = e;
    } finally {
      this.asyncStates.thin1.loading = false;
    }
  }
}
```
Alternatively, if that turns out to be weird, we can use a `loading` or `pending` suffix for each thing, like `thing1Loading`, `thing1Error`, and `thing1Result`.
This should probably be encapsulated in a helper, so we can write things like this:
```ts
class MyStore {
  asyncStates = mobxAsyncStates("thing1", "thing2");
  *doThing() {
    this.thing1 = yield* mobxFlow(asyncStates.thing1, asyncThing());
  }
}
```
I suspect adding the result in to the state would be bad, because it would require the type of the result.

With this setup, we can also have a generic `get error` or `get loading` that returns whether any async state is in error/loading.
