import React, { Component, ErrorInfo, ReactNode } from "react";
import { ErrorScreen } from "@/components/internal/ErrorScreen";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class GlobalErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({ errorInfo });
    // Log seguro do erro para auditoria interna
    console.error("[DragonCorp Boundary]", error.name, error.message, errorInfo.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  public render() {
    if (this.state.hasError) {
      const { error, errorInfo } = this.state;
      return (
        <ErrorScreen
          code="ERRO INESPERADO"
          title="Algo saiu do lugar"
          message="Seus dados e treinos continuam salvos. Tente de novo em instantes."
          primary={{ label: "Tentar de novo", icon: "refresh", onPress: this.handleReset }}
          details={error ? `${error.toString()}${errorInfo?.componentStack ? `\n${errorInfo.componentStack}` : ""}` : undefined}
        />
      );
    }

    return this.props.children;
  }
}
