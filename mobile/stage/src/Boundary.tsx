import { Component, type ReactNode } from "react"
import { fault } from "./shell"

type Props = { about: string; instead: ReactNode; children: ReactNode }

export class Boundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error) {
    fault(`${this.props.about}: ${error.message}`)
  }

  render() {
    return this.state.failed ? this.props.instead : this.props.children
  }
}
