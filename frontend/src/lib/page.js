import { createElement, lazy, useState } from "react";

const again = (load) => new Promise((done) => setTimeout(done, 800)).then(load);

/**
 * A screen whose code is fetched on its own, and can be fetched ahead of time with `Page.preload()`.
 * `alongside` starts fetching what the screen asks for right after it appears, without waiting for it.
 */
export function page(load, alongside) {
  let loading;
  let ready;
  const start = () => {
    if (!loading) {
      alongside?.().catch(() => {});
      loading = load().catch(() => again(load)); // one bad moment of the network is not the end
      loading.then((mod) => { ready = mod.default; }, () => { loading = undefined; });
    }
    return loading;
  };
  const Later = lazy(start);
  // `lazy` waits a moment even for code that is there already, and that moment would be seen as a blink.
  function Page(props) {
    const [Screen] = useState(() => ready ?? Later);
    return createElement(Screen, props);
  }
  Page.preload = () => start().then(() => {}, () => {});
  return Page;
}
