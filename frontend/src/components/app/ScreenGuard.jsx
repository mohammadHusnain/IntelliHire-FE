import { Component } from "react";
import { PageState } from "./ui/states";

/** A screen that breaks says so in its own place: the menu and the header stay, and another page still opens. */
export default class ScreenGuard extends Component {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <PageState
        kind="error"
        title="This page could not be shown"
        message="Nothing you saved is lost. Reload the page, or open another one from the menu."
        action={<button type="button" onClick={() => window.location.reload()} className="btn-secondary">Reload the page</button>}
      />
    );
  }
}
