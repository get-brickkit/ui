::only react
`Kbd` is one key and `KbdGroup` is keys that are pressed together.

```tsx
<Kbd name="enter" />
<KbdGroup keys={["mod", "k"]} />
```

::end
::only effect
`Kbd` is one key and `KbdGroup` is keys that are pressed together.

```ts
Kbd(h, { props: { name: "enter" } });
KbdGroup(h, { props: { keys: ["mod", "k"] } });
```

Give each one a `key` when a view has more than one.
::end

`mod` is ⌘ on a Mac and Ctrl everywhere else. A server cannot know which, so the key stays unseen until the browser says it. Its place has room for both, and nothing moves.

On a button, set `tone` to `inherit`, so the keys take the colours of the button.

Drawing a key does not listen for it. `onShortcut` in `core/kbd.ts` listens on the whole page, and leaves people alone who are typing.

### Keyboard

There is nothing to press.

### Screen readers

A key is read by its name. On a control, name the shortcut in `aria-keyshortcuts` and set `silent`, so people hear it once and not twice.
