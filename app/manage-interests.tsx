import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
  Alert,
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Search, X, Tv, AlertCircle } from "lucide-react-native";
import { Chip } from "../src/components/ui/Chip";
import { Button } from "../src/components/ui/Button";
import { ScreenHeader } from "../src/components/ui/ScreenHeader";
import { AuroraBackground } from "../src/components/ui/AuroraBackground";
import {
  getUserInterests,
  setUserInterests,
  searchChannels,
  type ChannelSearchResult,
} from "../src/features/interests/api";
import { STUDY_TOPICS } from "../src/features/interests/topics";
import { useInterestsManager } from "../src/features/interests/hooks";
import { useFeedStore } from "../src/features/feed/store";

export default function ManageInterests() {
  const router = useRouter();
  const setNeedsRefresh = useFeedStore((s) => s.setNeedsRefresh);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const {
    followedChannels,
    isLoadingChannels,
    channelsError,
    toggleChannel,
    reloadChannels,
  } = useInterestsManager();

  const [channelQuery, setChannelQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ChannelSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchReqIdRef = useRef(0);

  const loadTopics = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const result = await getUserInterests();
      setSelectedIds(result);
    } catch (err: any) {
      setLoadError(err?.message || "Failed to load current interests.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTopics();
  }, []);

  // Debounced channel search with race-condition guard
  useEffect(() => {
    const trimmed = channelQuery.trim();
    if (!trimmed) {
      searchReqIdRef.current++;
      setSearchResults([]);
      setSearchError(null);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      const reqId = ++searchReqIdRef.current;
      setIsSearching(true);
      setSearchError(null);
      try {
        const results = await searchChannels(trimmed);
        if (reqId !== searchReqIdRef.current) return;
        setSearchResults(results);
        if (results.length === 0) {
          setSearchError(`No channels found matching "${trimmed}"`);
        }
      } catch (err: any) {
        if (reqId !== searchReqIdRef.current) return;
        setSearchError(err?.message || "Failed to search channels");
      } finally {
        if (reqId === searchReqIdRef.current) setIsSearching(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [channelQuery]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleToggleChannel = async (channelId: string, name: string) => {
    const isFollowed = followedChannels.some((c) => c.channel_id === channelId);
    try {
      await toggleChannel(channelId, name, isFollowed);
    } catch (err: any) {
      Alert.alert(
        "Error",
        err?.message || `Failed to ${isFollowed ? "unfollow" : "follow"} channel.`
      );
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await setUserInterests(selectedIds);
      setNeedsRefresh(true);
      Alert.alert("Saved", "Your topics have been updated.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Failed to save your interests.");
    } finally {
      setIsSaving(false);
    }
  };

  const isSaveDisabled = selectedIds.length < 3;

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <ScreenHeader
          title="Manage Interests"
          subtitle="Topics & followed YouTube channels"
          onBack={() => router.back()}
        />

        {isLoading ? (
          <View className="flex-1 justify-center items-center">
            <ActivityIndicator size="large" color="#4F46E5" />
            <Text className="text-[#64748B] text-xs mt-3 font-medium">
              Loading your interests...
            </Text>
          </View>
        ) : loadError ? (
          <View className="flex-1 justify-center items-center px-6">
            <View className="w-full max-w-[320px] bg-rose-50 border border-rose-200/80 rounded-3xl p-6 items-center">
              <View className="w-11 h-11 rounded-2xl bg-white border border-rose-100 items-center justify-center mb-3">
                <AlertCircle size={22} color="#E11D48" />
              </View>
              <Text className="text-sm font-bold text-[#0F172A] mb-1">
                Couldn't load topics
              </Text>
              <Text className="text-xs text-rose-700 text-center mb-4">
                {loadError}
              </Text>
              <View className="w-36">
                <Button label="Retry" size="sm" onPress={loadTopics} />
              </View>
            </View>
          </View>
        ) : (
          <>
            <ScrollView
              className="flex-1 px-5 mt-4"
              contentContainerStyle={{ paddingBottom: 32 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Section 1: Study Topics */}
              <Text className="text-lg font-extrabold text-[#0F172A] mb-1 tracking-tight">
                Study Topics
              </Text>
              <Text className="text-[#64748B] text-xs mb-4 leading-relaxed">
                Select at least 3 topics to personalize your feed and AI tutor.
              </Text>

              <View className="flex-row flex-wrap gap-2 mb-7">
                {STUDY_TOPICS.map((topic) => (
                  <Chip
                    key={topic.id}
                    label={topic.name}
                    isActive={selectedIds.includes(topic.id)}
                    icon={topic.icon}
                    onPress={() => toggleSelect(topic.id)}
                  />
                ))}
              </View>

              {/* Section 2: Channel Search */}
              <Text className="text-base font-extrabold text-[#0F172A] mb-1 tracking-tight">
                Follow YouTube Channels
              </Text>
              <Text className="text-[#64748B] text-xs mb-3 leading-relaxed">
                Search educational creators to pull their uploads into your feed.
              </Text>

              <View className="flex-row items-center bg-white border border-slate-200/80 rounded-2xl px-3.5 py-2.5 mb-4">
                <Search size={16} color="#94A3B8" />
                <TextInput
                  value={channelQuery}
                  onChangeText={setChannelQuery}
                  placeholder="Search (e.g. 3Blue1Brown, Veritasium)..."
                  placeholderTextColor="#94A3B8"
                  className="flex-1 text-sm text-[#0F172A] ml-2.5 p-0 font-medium"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                />
                {channelQuery.length > 0 ? (
                  <Pressable
                    onPress={() => setChannelQuery("")}
                    hitSlop={8}
                    className="w-6 h-6 rounded-full bg-slate-100 items-center justify-center"
                  >
                    <X size={13} color="#64748B" />
                  </Pressable>
                ) : null}
              </View>

              {isSearching ? (
                <View className="py-4 items-center mb-4">
                  <ActivityIndicator size="small" color="#4F46E5" />
                  <Text className="text-xs text-[#64748B] mt-2 font-medium">
                    Searching channels...
                  </Text>
                </View>
              ) : searchError ? (
                <View className="p-3.5 mb-4 rounded-2xl bg-rose-50 border border-rose-200/80">
                  <Text className="text-xs text-rose-700 text-center font-medium">
                    {searchError}
                  </Text>
                </View>
              ) : searchResults.length > 0 ? (
                <View className="mb-6 gap-2">
                  <Text className="text-xs font-extrabold text-[#64748B] uppercase tracking-wider mb-1 px-0.5">
                    Search Results
                  </Text>
                  {searchResults.map((result) => {
                    const isFollowed = followedChannels.some(
                      (c) => c.channel_id === result.channelId
                    );
                    return (
                      <View
                        key={result.channelId}
                        className="flex-row items-center justify-between p-3.5 rounded-2xl bg-white border border-slate-200/60"
                      >
                        <View className="flex-row items-center gap-3 flex-1 mr-3">
                          {result.thumbnailUrl ? (
                            <Image
                              source={{ uri: result.thumbnailUrl }}
                              className="w-9 h-9 rounded-full bg-slate-100"
                            />
                          ) : (
                            <View className="w-9 h-9 rounded-full bg-indigo-50 items-center justify-center">
                              <Tv size={16} color="#4F46E5" />
                            </View>
                          )}
                          <Text
                            className="text-sm font-bold text-[#0F172A] flex-1"
                            numberOfLines={1}
                          >
                            {result.name}
                          </Text>
                        </View>

                        <Pressable
                          onPress={() =>
                            handleToggleChannel(result.channelId, result.name)
                          }
                          className={`px-3.5 py-1.5 rounded-full border ${isFollowed
                              ? "bg-slate-100 border-slate-200"
                              : "bg-[#0F172A] border-[#0F172A]"
                            }`}
                        >
                          <Text
                            className={`text-xs font-bold ${isFollowed ? "text-[#64748B]" : "text-white"
                              }`}
                          >
                            {isFollowed ? "Following" : "Follow"}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              {/* Section 3: Currently Following */}
              <View className="mb-4">
                <View className="flex-row items-center justify-between mb-2 px-0.5">
                  <Text className="text-base font-extrabold text-[#0F172A] tracking-tight">
                    Following
                  </Text>
                  <Text className="text-xs font-bold text-[#4F46E5]">
                    {followedChannels.length}{" "}
                    {followedChannels.length === 1 ? "channel" : "channels"}
                  </Text>
                </View>

                {isLoadingChannels ? (
                  <View className="py-4 items-center">
                    <ActivityIndicator size="small" color="#4F46E5" />
                  </View>
                ) : channelsError ? (
                  <View className="p-4 rounded-2xl bg-rose-50 border border-rose-200/80 items-center gap-2">
                    <Text className="text-xs text-rose-700 text-center">
                      {channelsError}
                    </Text>
                    <View className="w-28">
                      <Button
                        label="Retry"
                        size="sm"
                        variant="secondary"
                        onPress={reloadChannels}
                      />
                    </View>
                  </View>
                ) : followedChannels.length === 0 ? (
                  <View className="p-5 rounded-3xl bg-white border border-dashed border-slate-200 items-center justify-center">
                    <Text className="text-xs text-[#64748B] text-center font-medium">
                      No channels followed yet. Search above to add creators.
                    </Text>
                  </View>
                ) : (
                  <View className="flex-row flex-wrap gap-2">
                    {followedChannels.map((channel) => (
                      <View
                        key={channel.channel_id}
                        className="flex-row items-center bg-white border border-slate-200/70 rounded-full pl-3.5 pr-2 py-1.5"
                      >
                        <Text
                          className="text-xs font-semibold text-[#0F172A] mr-1.5 max-w-[180px]"
                          numberOfLines={1}
                        >
                          {channel.name}
                        </Text>
                        <Pressable
                          onPress={() =>
                            handleToggleChannel(channel.channel_id, channel.name)
                          }
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={`Unfollow ${channel.name}`}
                          className="w-5 h-5 rounded-full bg-slate-100 items-center justify-center active:bg-slate-200"
                        >
                          <X size={11} color="#64748B" />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </ScrollView>

            <View className="px-5 py-4 border-t border-slate-200/60 bg-white">
              <View className="flex-row items-center justify-between mb-3">
                <Text className="text-[#64748B] text-xs font-medium">
                  Selected topics
                </Text>
                <Text
                  className={`text-xs font-bold ${selectedIds.length >= 3 ? "text-emerald-600" : "text-[#4F46E5]"
                    }`}
                >
                  {selectedIds.length} of 3 minimum
                </Text>
              </View>

              <Button
                label="Save Changes"
                onPress={handleSave}
                isLoading={isSaving}
                disabled={isSaveDisabled}
                variant="primary"
              />
            </View>
          </>
        )}
      </SafeAreaView>
    </AuroraBackground>
  );
}
