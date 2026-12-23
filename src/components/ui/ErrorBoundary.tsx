import React from "react";
import { View, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AlertTriangle } from "lucide-react-native";
import { Button } from "./Button";

type Props = {
  children: React.ReactNode;
};

type State = {
  hasError: boolean;
  errorMessage: string | null;
};

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || "Something went wrong.",
    };
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView className="flex-1 bg-[#F9F9FB] items-center justify-center px-6">
          <View className="w-full max-w-[340px] bg-white rounded-3xl p-6 border border-slate-200/70 items-center">
            <View className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 items-center justify-center mb-4">
              <AlertTriangle size={24} color="#E11D48" strokeWidth={2} />
            </View>
            <Text className="text-lg font-extrabold text-[#0F172A] text-center mb-1.5">
              Something went wrong
            </Text>
            <Text className="text-xs text-[#64748B] text-center leading-relaxed mb-5">
              {this.state.errorMessage || "An unexpected error occurred in the app."}
            </Text>
            <Button label="Try Again" onPress={this.handleReset} variant="primary" />
          </View>
        </SafeAreaView>
      );
    }

    return this.props.children;
  }
}
