"use client";

import { Component, type ReactNode, type ErrorInfo } from "react";
import { Trouble } from "@/components/trouble";
import { spotifyMessageFromDigest } from "@/lib/spotify/errors";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: (Error & { digest?: string }) | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Error caught by boundary:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return <Trouble message={spotifyMessageFromDigest(this.state.error?.digest)} retry={() => this.setState({ hasError: false, error: null })} />;
    }

    return this.props.children;
  }
}
