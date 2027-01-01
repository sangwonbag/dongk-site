import React from 'react';

// Optional enhancements must not replace the surrounding page when a chunk
// cannot load. Keep recovery local and leave the page's normal actions usable.
export default class OptionalContentBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    return this.state.hasError ? (this.props.fallback ?? null) : this.props.children;
  }
}
