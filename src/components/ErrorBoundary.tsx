import { Component, type ReactNode } from 'react'

// Si WebGL est absent ou plante (vieux pilote, machine du jury), on garde l'affiche au lieu d'une page blanche.
// Sert aussi ailleurs : `raison` dit ce qui a été remplacé, dans la console.
export default class ErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode; raison?: string }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.warn(this.props.raison ?? 'Scène 3D désactivée :', error)
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
