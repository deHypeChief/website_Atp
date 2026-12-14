import { Component, ReactNode } from "react"
import { ErrorState } from "@/components/page/page"

/**
 * Keeps a crash inside the page where it happened: the menu stays usable and the admin
 * can move on. The frame resets it when the address changes.
 */
export class PageErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
    state = { error: null as unknown }
    static getDerivedStateFromError(error: unknown) { return { error } }
    componentDidCatch(error: unknown) { console.error("Admin page crashed:", error) }
    render() {
        if (this.state.error) {
            return <ErrorState title="Something on this page broke." error={this.state.error} retry={() => this.setState({ error: null })} />
        }
        return this.props.children
    }
}
