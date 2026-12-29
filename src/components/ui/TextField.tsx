import React, { useState } from "react";
import { TextInput, TextInputProps, View, Text, Pressable } from "react-native";
import { Eye, EyeOff } from "lucide-react-native";
import { colors } from "../../theme/colors";

type Props = TextInputProps & {
  label: string;
  error?: string;
  hint?: string;
  labelRight?: React.ReactNode;
};

export function TextField({
  label,
  error,
  hint,
  labelRight,
  secureTextEntry,
  onFocus,
  onBlur,
  accessibilityLabel,
  ...inputProps
}: Props) {
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const isSecure = secureTextEntry && !showPassword;

  return (
    <View className="w-full mb-4">
      <View className="flex-row items-center justify-between mb-1.5 gap-2">
        <Text className="text-xs font-semibold text-slate-700 tracking-wide">
          {label}
        </Text>
        {labelRight ? (
          labelRight
        ) : hint ? (
          <Text className="text-xs text-ink-secondary font-normal">{hint}</Text>
        ) : null}
      </View>

      <View
        className={`bg-card rounded-2xl min-h-[48px] flex-row items-center justify-between border ${
          error
            ? "border-rose-400 bg-rose-50/20"
            : isFocused
            ? "border-ink border-[1.5px]"
            : "border-black/[0.08]"
        }`}
      >
        <TextInput
          className="text-ink text-sm px-4 py-3 flex-1 font-medium"
          placeholderTextColor={colors.ink.secondary}
          secureTextEntry={isSecure}
          accessibilityLabel={accessibilityLabel ?? label}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          {...inputProps}
        />
        {secureTextEntry ? (
          <Pressable
            onPress={() => setShowPassword(!showPassword)}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? "Hide password" : "Show password"}
            className="w-11 h-11 items-center justify-center mr-1"
          >
            {showPassword ? (
              <EyeOff size={18} color={colors.ink.secondary} strokeWidth={1.75} />
            ) : (
              <Eye size={18} color={colors.ink.secondary} strokeWidth={1.75} />
            )}
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <Text className="text-rose-700 text-xs mt-1.5 font-medium ml-1">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
