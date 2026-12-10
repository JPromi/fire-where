import Firedepartment from "@/assets/icons/firedepartment.svg";
import Firetruck from "@/assets/icons/firetruck.svg";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { uiError } from "@/components/ui/ErrorMessage";
import { IconSymbol } from "@/components/ui/IconSymbol";
import { OperationTypeView } from "@/components/ui/OperationTypeView";
import { Colors } from "@/constants/Colors";
import { CONFIG } from "@/constants/Config";
import { GrisuOperation } from "@/dtos/GrisuOperation.dto";
import { ServiceOriginEnum } from "@/enums/ServiceOriginEnum";
import { useDynamicSide } from "@/hooks/useDynamicSide";
import { Operation } from "@/models/Operation";
import { LaInfoscreenService } from "@/services/LaInfoscreenService";
import { SettingService } from "@/services/local/SettingService";
import { OperationService } from "@/services/OperationService";
import { title } from "@/utils/TitleFunction";
import { useHeaderTitleOnFocus } from "@/utils/UseHeaderTitleOnFocus";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  PixelRatio,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  useColorScheme,
  View,
} from "react-native";

export default function OperationDetailScreen() {
  const { t } = useTranslation();
  const { uuid } = useLocalSearchParams<{ uuid: string }>();
  const colorScheme = useColorScheme();
  const theme = colorScheme === "dark" ? "dark" : "light";
  const dynamicSide = useDynamicSide();
  const animationValues = useRef<Animated.Value[]>([]);
  const screenWidth = Dimensions.get("window").width;
  const [loading, setLoading] = useState(true);

  const [nerdMode, setNerdMode] = useState(false);

  const [refreshing, setRefreshing] = useState(false);
  const [expandedItems, setExpandedItems] = useState<{
    [key: number]: boolean;
  }>({});

  const [operation, setOperation] = useState<Operation | undefined>(undefined);
  const [infoscreenOperation, setInfoscreenOperation] = useState<GrisuOperation | undefined>(undefined);
  const [laShowExtendedData, setLaShowExtendedData] = useState(false);

  const pageTitle = title(operation?.alarm?.message ?? "...");
  useHeaderTitleOnFocus(pageTitle);

  useEffect(() => {
    getOperation(uuid);
    // Load nerd mode setting
    SettingService.getByKey("nerdMode").then((value) => {
      if (value) {
        setNerdMode(value as boolean);
      } else {
        setNerdMode(false);
      }
    });
  }, [uuid]);

  useEffect(() => {
    const count =
      (operation?.firedepartments?.length || 0) +
      (operation?.units?.length || 0);
    animationValues.current = Array.from(
      { length: count },
      () => new Animated.Value(0),
    );
  }, [operation]);

  async function getOperation(uuid: string, setLoadingState: boolean = true) {
    if (setLoadingState) {
      setLoading(true);
    }
    try {
      const loadedOperation = await OperationService.getOperation(uuid);
      setOperation(loadedOperation);

      // load LA extended data if enabled
      if (loadedOperation.system.serviceOrigin === ServiceOriginEnum.LA_WASTL_PUB) {
        const laExtendedMode = await SettingService.getByKey("laExtendedMode") === true;
        setLaShowExtendedData(laExtendedMode);

        if (laExtendedMode) {
          setLoading(false);
          setRefreshing(false);
          const operationsNow = await LaInfoscreenService.getActiveOperations();

          let laOperation = operationsNow?.CurrentState === "data"
            ? operationsNow.EinsatzData?.find((op) => op.EinsatzID === loadedOperation.externalIds.lowerAustriaSysId)
            : undefined;

            if (!laOperation) {
              const operationsHistory = await LaInfoscreenService.getHistoryOperations();
              if (operationsHistory?.CurrentState === "data") {
                laOperation = operationsHistory.EinsatzData?.find((op) => op.EinsatzID === loadedOperation.externalIds.lowerAustriaSysId);
              }
            }

          setInfoscreenOperation(laOperation);
          if (laOperation) {
            updateOperationWithLaExtendedData(loadedOperation, laOperation);
          }
        }
      }
    } catch (error: any) {
      console.error(error);
      uiError(
        error.request?.status === 404
          ? t("common.error.notFound")
          : t("common.error.internalServerError"),
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  function onRefresh() {
    if (!uuid) return;
    setRefreshing(true);

    getOperation(uuid, false);
  }

  function getDate(dateString: string | undefined, ignoreAnonymization: boolean = false): string {
    if (dateString) {
      const date = new Date(dateString);

      let dateResult = date.toLocaleDateString("de-DE", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });

      if (!ignoreAnonymization && operation?.system.serviceOrigin === ServiceOriginEnum.CA_LFV_PUB) {
        dateResult = dateResult.slice(0, -2) + "xx";
      }

      return dateResult;
    } else {
      return t("common.unknown");
    }
  }

  function getOperationTotalTime(): string {
    if (!operation.startTime) return "---";
    const start = new Date(operation.startTime);
    const end = operation.endTime ? new Date(operation.endTime) : new Date();
    const diff = end.getTime() - start.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, "0")} ${t("common.time.hours")}`;
    } else {
      return `${minutes} ${t("common.time.minutes")}`;
    }
  }

  function expand(index: number) {
    const isExpanded = expandedItems[index];
    setExpandedItems((prev) => ({ ...prev, [index]: !isExpanded }));

    Animated.timing(animationValues.current[index], {
      toValue: isExpanded ? 0 : 1,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }

  function getAnonymizedUnitDate(dateString: string | undefined): string {
    if (!dateString) return t("common.unknown");

    const date = new Date(dateString);
    var newDateString = date.toLocaleDateString("de-DE", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

    if (
      operation.system.serviceOrigin === ServiceOriginEnum.LA_WASTL_PUB && !infoscreenOperation
    ) {
      newDateString = newDateString.slice(0, -1) + "x";
      return newDateString;
    } else if(operation?.system.serviceOrigin === ServiceOriginEnum.CA_LFV_PUB) {
      newDateString = newDateString.slice(0, -2) + "xx";
      return newDateString;
    } else {
      return newDateString;
    }
  }

  function shareFiredepartment() {
    if (CONFIG.informations.app.webUrl === null) return;

    const url = `${CONFIG.informations.app.webUrl}/operation/details/${operation?.uuid}`;

    var alarm = ""

    if (operation?.alarm?.level?.toString() || operation?.alarm?.type || operation?.alarm?.levelAddition) {
      alarm = `${operation?.alarm?.type}${operation?.alarm?.level?.toString() || ""}${operation?.alarm?.levelAddition || ""}`;
    } else if (operation?.alarm?.tyrolCategory) {
      alarm = `${operation?.alarm?.tyrolOrganization}-${operation?.alarm?.tyrolOutOrder}-${operation?.alarm?.tyrolCategory}`;
    }

    Share.share({
      message: t("operation.details.shareMessage", {
        alarm: alarm,
        title: operation?.alarm?.message ?? "",
        url: url,
      }),
    });
  }

  function supportsShare() {
    if (!CONFIG.informations.app.webUrl) return false;
    if (Platform.OS !== "web") return true;
    return (
      typeof navigator !== "undefined" && typeof navigator.share === "function"
    );
  }

  function withViennaTimeZone(value: string | null): string | undefined {
    if (!value) return undefined;

    const wallTime = Date.parse(`${value}Z`);
    if (!Number.isFinite(wallTime)) return undefined;

    const options: Intl.DateTimeFormatOptions = {
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
      hourCycle: "h23",
    };
    const vienna = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "Europe/Vienna" });
    const expected = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(wallTime);

    // Use the offset that reproduces the API's wall-clock time in Vienna.
    for (const offset of ["+01:00", "+02:00"]) {
      const result = `${value}${offset}`;
      if (vienna.format(new Date(result)) === expected) return result;
    }
    return undefined;
  }

  // LA extended data
  function updateOperationWithLaExtendedData(operation: Operation, laOperation: GrisuOperation) {
    const updatedOperation: Operation = {
      ...operation
    };

    if (laOperation.Dispositionen && laOperation.Dispositionen.length > 0) {

      // Firedepartments
      for (const dispo of operation.firedepartments || []) {
        const laDispo = laOperation.Dispositionen.find((d) => d.Name === dispo.firedepartment?.name);

        if (laDispo) {
          dispo.alarmTime = withViennaTimeZone(laDispo.AlarmTime) ?? dispo.alarmTime;
          dispo.dispoTime = withViennaTimeZone(laDispo.DispoTime) ?? dispo.dispoTime;
          dispo.outTime = withViennaTimeZone(laDispo.AusTime) ?? dispo.outTime;
          dispo.inTime = withViennaTimeZone(laDispo.EinTime) ?? dispo.inTime;
        }
      }

      // Units
      for (const dispo of operation.units || []) {
        const laDispo = laOperation.Dispositionen.find((d) => d.Name === dispo.unit?.name);

        if (laDispo) {
          dispo.alarmTime = withViennaTimeZone(laDispo.AlarmTime) ?? dispo.alarmTime;
          dispo.dispoTime = withViennaTimeZone(laDispo.DispoTime) ?? dispo.dispoTime;
          dispo.outTime = withViennaTimeZone(laDispo.AusTime) ?? dispo.outTime;
          dispo.inTime = withViennaTimeZone(laDispo.EinTime) ?? dispo.inTime;
        }
      }
      
    }

    updatedOperation.startTime =
      withViennaTimeZone(laOperation.EinsatzErzeugt) ?? operation.startTime;

    setOperation(updatedOperation);
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () =>
            supportsShare() ? (
              <Pressable
                accessibilityLabel="Platzhalter"
                accessibilityRole="button"
                hitSlop={10}
                onPress={() => {
                  shareFiredepartment();
                }}
                style={{
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  marginVertical: 6,
                  marginHorizontal: Platform.OS === "ios" ? undefined : 14,
                  minHeight: 24,
                  width: 24,
                }}
              >
                <IconSymbol
                  name="square.and.arrow.up"
                  size={22}
                  color={Colors[theme].tint}
                />
              </Pressable>
            ) : undefined,
        }}
      />
      <ThemedView style={[styles.container]}>
        {loading ? (
          <View
            style={{
              flex: 1,
              justifyContent: "center",
              alignItems: "center",
              marginBottom: dynamicSide.bottom + 50,
            }}
          >
            <ActivityIndicator
              size="large"
              color={Colors[colorScheme ?? "light"].tint}
            />
          </View>
        ) : operation ? (
          <ScrollView
            style={{
              flex: 1,
              paddingLeft: dynamicSide.left,
              paddingRight: dynamicSide.right,
            }}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
          >
            <View
              style={{
                padding: 20,
                paddingBottom:
                  Platform.OS === "ios"
                    ? dynamicSide.bottom + 20
                    : dynamicSide.bottom + 20 + 50,
              }}
            >
              {/* Top Informations */}
              <View
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 24,
                  marginBottom: 20,
                  width: "100%",
                  maxWidth: 1000,
                  alignSelf: "center",
                }}
              >
                {/* Header */}
                <View
                  style={{
                    display: "flex",
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <OperationTypeView alarm={operation.alarm} size="detail" />

                  <View
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-end",
                      flex: 1,
                    }}
                  >
                    <ThemedText
                      // numberOfLines={1}
                      // ellipsizeMode="tail"
                      style={{
                        fontWeight: "bold",
                        fontSize: 18,
                        maxWidth: "90%",
                        textAlign: "right",
                      }}
                    >
                      {operation.alarm?.message}
                    </ThemedText>
                    <ThemedText
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      style={{
                        fontWeight: "regular",
                        fontSize: 14,
                        maxWidth: "90%",
                        textAlign: "right",
                        opacity: 0.5,
                      }}
                    >
                      {operation.address?.location}
                    </ThemedText>
                  </View>
                </View>

                {/* Informations */}
                <View
                  style={{
                    display: "flex",
                    flexDirection: "row",
                    alignItems: "flex-start",
                    gap: 12,
                    justifyContent: "space-between",
                  }}
                >
                  <View>
                    <ThemedText
                      style={{
                        opacity: 0.5,
                        fontSize: 14,
                        lineHeight: 15,
                      }}
                    >
                      {t("operation.details.alarmed")}
                    </ThemedText>
                    <ThemedText>{getDate(operation.startTime)}</ThemedText>
                  </View>
                  { operation?.system.serviceOrigin == ServiceOriginEnum.CA_LFV_PUB ? (
                    <View>
                      <ThemedText
                        style={{
                          opacity: 0.5,
                          fontSize: 14,
                          lineHeight: 15,
                          textAlign: "right",
                        }}
                      >
                        {t("operation.details.status")}
                      </ThemedText>
                      <ThemedText
                        style={{
                          textAlign: "right",
                        }}
                      >
                        {operation.endTime
                          ? t("operation.details.operationEnded")
                          : t("operation.details.inOperation")}
                      </ThemedText>
                    </View>
                  ) : (
                    <View>
                      <ThemedText
                        style={{
                          opacity: 0.5,
                          fontSize: 14,
                          lineHeight: 15,
                          textAlign: "right",
                        }}
                      >
                        {operation.endTime
                          ? t("operation.details.operationDuration")
                          : t("operation.details.inOperationSince")}
                      </ThemedText>
                      <ThemedText
                        style={{
                          textAlign: "right",
                        }}
                      >
                        {getOperationTotalTime()}
                      </ThemedText>
                    </View>
                  ) }
                  
                </View>
              </View>

              {/* La Extended Data */}
              { infoscreenOperation && laShowExtendedData && (
                <View
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    borderColor: Colors[colorScheme ?? "light"].border,
                    borderWidth: 1,
                    borderRadius: 8,
                    padding: 12,
                    paddingTop: 20,
                    marginBottom: 20,
                    width: "100%",
                    maxWidth: 1000,
                    alignSelf: "center",
                    gap: 12,
                  }}>

                  {/* Title */}
                  <View
                    style={{
                      paddingHorizontal: 6,
                      top: -7,
                      left: 6,
                      position: "absolute",
                      backgroundColor: Colors[colorScheme ?? "light"].background,
                    }}>
                    <ThemedText
                      style={{
                        opacity: 0.5,
                        fontSize: 14,
                        lineHeight: 15,
                      }}>
                      {t("operation.details.extendedData.title")}
                    </ThemedText>
                  </View>

                  {/* Additional Information */}
                  { infoscreenOperation.Bemerkung && (
                    <View>
                      <ThemedText
                        style={{
                          opacity: 0.5,
                          fontSize: 14,
                          lineHeight: 15,
                        }}
                      >
                        {t("operation.details.extendedData.additionalInformation")}
                      </ThemedText>
                      <ThemedText>{infoscreenOperation.Bemerkung}</ThemedText>
                    </View>
                  )}
                  
                  {/* Address */}
                  <View>
                    <ThemedText
                      style={{
                        opacity: 0.5,
                        fontSize: 14,
                        lineHeight: 15,
                      }}
                    >
                      {t("operation.details.extendedData.address")}
                    </ThemedText>
                    <ThemedText>{infoscreenOperation.Strasse} {infoscreenOperation.Nummer1} {infoscreenOperation.Nummer2} {infoscreenOperation.Nummer3}</ThemedText>
                    <ThemedText>{infoscreenOperation.Ort} {infoscreenOperation.Plz}</ThemedText>
                  </View>

                  {/* Objekt */}
                  { infoscreenOperation.Objekt && (
                    <View>
                      <ThemedText
                        style={{
                          opacity: 0.5,
                          fontSize: 14,
                          lineHeight: 15,
                        }}
                      >
                        {t("operation.details.extendedData.object")}
                      </ThemedText>
                      <ThemedText>{infoscreenOperation.Objekt}</ThemedText>
                    </View>
                  )}
                </View>
              ) }

              {/* Resource Sum */}
              {operation.firedepartments?.length > 0 ||
              operation.units?.length > 0 ? (
                <View
                  style={{
                    display: "flex",
                    flexDirection: "row",
                    borderColor: Colors[colorScheme ?? "light"].border,
                    borderWidth: 1,
                    borderRadius: 8,
                    padding: 12,
                    marginBottom: 20,
                    width: "100%",
                    maxWidth: 1000,
                    alignSelf: "center",
                  }}
                >
                  {operation.firedepartments?.length > 0 && (
                    <View
                      style={{
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        flex: 1,
                      }}
                    >
                      <Firedepartment
                        style={{
                          width: 32,
                          height: 32,
                        }}
                        color={Colors[colorScheme ?? "light"].text}
                      />
                      <ThemedText>
                        {t("operation.details.summary.firedepartment", {
                          count: operation.firedepartments.length,
                        })}
                      </ThemedText>
                    </View>
                  )}
                  {operation.firedepartments?.length > 0 &&
                    operation.units?.length > 0 && (
                      <View
                        style={{
                          width: 1,
                          backgroundColor:
                            Colors[colorScheme ?? "light"].border,
                          height: "100%",
                          marginHorizontal: 12,
                        }}
                      />
                    )}
                  {operation.units?.length > 0 && (
                    <View
                      style={{
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        flex: 1,
                      }}
                    >
                      <Firetruck
                        style={{
                          width: 32,
                          height: 32,
                        }}
                        color={Colors[colorScheme ?? "light"].text}
                      />
                      <ThemedText>
                        {t("operation.details.summary.unit", {
                          count: operation.units.length,
                        })}
                      </ThemedText>
                    </View>
                  )}
                </View>
              ) : null}
              {/* Units and Firedepartments */}
              <View
                style={{
                  display: "flex",
                  flexDirection: "row",
                  gap: 12,
                  flexWrap: "wrap",
                  maxWidth: 1000,
                  width: "100%",
                  alignSelf: "center",
                }}
              >
                {operation.firedepartments?.map((fd, index) => {
                  const animatedHeight = animationValues.current[index]
                    ? animationValues.current[index].interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, 125 * PixelRatio.getFontScale()],
                      })
                    : 0;
                  return (
                    <View
                      key={index}
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        display: "flex",
                        flexDirection: "column",
                        backgroundColor:
                          Colors[colorScheme ?? "light"].backgroundForeground,
                        width: "100%",
                        maxWidth:
                          screenWidth > 700
                            ? screenWidth > 1040
                              ? 500 - 6
                              : (screenWidth -
                                  40 -
                                  dynamicSide.left -
                                  dynamicSide.right) *
                                  0.5 -
                                7
                            : 700,
                      }}
                    >
                      <Pressable
                        style={{
                          display: "flex",
                          flexDirection: "row",
                          gap: 12,
                          width: "100%",
                        }}
                        onPress={() => expand(index)}
                      >
                        <View style={styles.extendedInformationIcon}>
                          <Firedepartment
                            height={28}
                            width={28}
                            color={Colors[colorScheme ?? "light"].text}
                          />
                          {fd.inTime ? (
                            <IconSymbol
                              name="arrow.left"
                              color={Colors[colorScheme ?? "light"].text}
                              size={14}
                            />
                          ) : fd.outTime ? (
                            <IconSymbol
                              name="arrow.right"
                              color={Colors[colorScheme ?? "light"].text}
                              size={14}
                            />
                          ) : fd.alarmTime ? (
                            <IconSymbol
                              name="wave.3.right"
                              color={Colors[colorScheme ?? "light"].text}
                              size={14}
                            />
                          ) : fd.dispoTime ? (
                            <IconSymbol
                              name="clipboard"
                              color={Colors[colorScheme ?? "light"].text}
                              size={14}
                            />
                          ) : null}
                        </View>
                        <ThemedText
                          numberOfLines={expandedItems[index] ? undefined : 1}
                          ellipsizeMode="tail"
                          style={{
                            marginTop: 2,
                            color: Colors[colorScheme ?? "light"].text,
                            fontWeight: "bold",
                            fontSize: 16,
                            maxWidth: "90%",
                            flex: 1,
                          }}
                        >
                          {fd.firedepartment?.name ??
                            t(
                              "operation.details.unit.placeholderFiredepartment",
                            )}
                        </ThemedText>
                        <View
                          style={{
                            transform: [
                              {
                                rotate: expandedItems[index]
                                  ? "180deg"
                                  : "0deg",
                              },
                            ],
                            height: 30,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <IconSymbol
                            name="chevron.down"
                            size={18}
                            color={Colors[colorScheme ?? "light"].text}
                          />
                        </View>
                      </Pressable>

                      <Animated.View
                        style={{ height: animatedHeight, overflow: "hidden" }}
                      >
                        <View
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 8,
                            marginTop: 8,
                          }}
                        >
                          <View style={styles.extendedInformationLine}>
                            <ThemedText
                              style={styles.extendedInformationLineDescription}
                            >
                              {t("operation.details.unit.alarmed")}
                            </ThemedText>
                            <ThemedText>
                              {fd.alarmTime
                                ? getAnonymizedUnitDate(fd.alarmTime)
                                : "---"}
                            </ThemedText>
                          </View>
                          <View style={styles.extendedInformationLine}>
                            <ThemedText
                              style={styles.extendedInformationLineDescription}
                            >
                              {t("operation.details.unit.disposition")}
                            </ThemedText>
                            <ThemedText>
                              {fd.dispoTime
                                ? getAnonymizedUnitDate(fd.dispoTime)
                                : "---"}
                            </ThemedText>
                          </View>
                          <View style={styles.extendedInformationLine}>
                            <ThemedText
                              style={styles.extendedInformationLineDescription}
                            >
                              {t("operation.details.unit.out")}
                            </ThemedText>
                            <ThemedText>
                              {fd.outTime
                                ? getAnonymizedUnitDate(fd.outTime)
                                : "---"}
                            </ThemedText>
                          </View>
                          <View style={styles.extendedInformationLine}>
                            <ThemedText
                              style={styles.extendedInformationLineDescription}
                            >
                              {t("operation.details.unit.in")}
                            </ThemedText>
                            <ThemedText>
                              {fd.inTime
                                ? getAnonymizedUnitDate(fd.inTime)
                                : "---"}
                            </ThemedText>
                          </View>
                        </View>
                      </Animated.View>
                    </View>
                  );
                })}
                {operation.units?.map((fd, index) => {
                  index += operation.firedepartments?.length || 0;
                  const animatedHeight = animationValues.current[index]
                    ? animationValues.current[index].interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, 125 * PixelRatio.getFontScale()],
                      })
                    : 0;
                  return (
                    <View
                      key={index}
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        display: "flex",
                        flexDirection: "column",
                        backgroundColor:
                          Colors[colorScheme ?? "light"].backgroundForeground,
                        width: "100%",
                        maxWidth:
                          screenWidth > 700
                            ? screenWidth > 1040
                              ? 500 - 6
                              : (screenWidth -
                                  40 -
                                  dynamicSide.left -
                                  dynamicSide.right) *
                                  0.5 -
                                6
                            : 700,
                      }}
                    >
                      <Pressable
                        style={{
                          display: "flex",
                          flexDirection: "row",
                          gap: 12,
                          width: "100%",
                        }}
                        onPress={() => expand(index)}
                      >
                        <View style={styles.extendedInformationIcon}>
                          <Firetruck
                            height={28}
                            width={28}
                            color={Colors[colorScheme ?? "light"].text}
                          />
                          {fd.inTime ? (
                            <IconSymbol
                              name="arrow.left"
                              color={Colors[colorScheme ?? "light"].text}
                              size={14}
                            />
                          ) : fd.outTime ? (
                            <IconSymbol
                              name="arrow.right"
                              color={Colors[colorScheme ?? "light"].text}
                              size={14}
                            />
                          ) : fd.alarmTime ? (
                            <IconSymbol
                              name="wave.3.right"
                              color={Colors[colorScheme ?? "light"].text}
                              size={14}
                            />
                          ) : fd.dispoTime ? (
                            <IconSymbol
                              name="clipboard"
                              color={Colors[colorScheme ?? "light"].text}
                              size={14}
                            />
                          ) : null}
                        </View>
                        <ThemedText
                          numberOfLines={expandedItems[index] ? undefined : 1}
                          ellipsizeMode="tail"
                          style={{
                            marginTop: 2,
                            color: Colors[colorScheme ?? "light"].text,
                            fontWeight: "bold",
                            fontSize: 16,
                            maxWidth: "90%",
                            flex: 1,
                          }}
                        >
                          {fd.unit?.name ??
                            t("operation.details.unit.placeholderUnit")}
                        </ThemedText>
                        <View
                          style={{
                            transform: [
                              {
                                rotate: expandedItems[index]
                                  ? "180deg"
                                  : "0deg",
                              },
                            ],
                            height: 30,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <IconSymbol
                            name="chevron.down"
                            size={18}
                            color={Colors[colorScheme ?? "light"].text}
                          />
                        </View>
                      </Pressable>

                      <Animated.View
                        style={{ height: animatedHeight, overflow: "hidden" }}
                      >
                        <View
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 8,
                            marginTop: 8,
                          }}
                        >
                          <View style={styles.extendedInformationLine}>
                            <ThemedText
                              style={styles.extendedInformationLineDescription}
                            >
                              {t("operation.details.unit.alarmed")}
                            </ThemedText>
                            <ThemedText>
                              {fd.alarmTime
                                ? getAnonymizedUnitDate(fd.alarmTime)
                                : "---"}
                            </ThemedText>
                          </View>
                          <View style={styles.extendedInformationLine}>
                            <ThemedText
                              style={styles.extendedInformationLineDescription}
                            >
                              {t("operation.details.unit.disposition")}
                            </ThemedText>
                            <ThemedText>
                              {fd.dispoTime
                                ? getAnonymizedUnitDate(fd.dispoTime)
                                : "---"}
                            </ThemedText>
                          </View>
                          <View style={styles.extendedInformationLine}>
                            <ThemedText
                              style={styles.extendedInformationLineDescription}
                            >
                              {t("operation.details.unit.out")}
                            </ThemedText>
                            <ThemedText>
                              {fd.outTime
                                ? getAnonymizedUnitDate(fd.outTime)
                                : "---"}
                            </ThemedText>
                          </View>
                          <View style={styles.extendedInformationLine}>
                            <ThemedText
                              style={styles.extendedInformationLineDescription}
                            >
                              {t("operation.details.unit.in")}
                            </ThemedText>
                            <ThemedText>
                              {fd.inTime
                                ? getAnonymizedUnitDate(fd.inTime)
                                : "---"}
                            </ThemedText>
                          </View>
                        </View>
                      </Animated.View>
                    </View>
                  );
                })}
              </View>
              {/* NerdInformations Information */}
              {nerdMode && (
                <>
                  <View
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
                      maxWidth: 1000,
                      width: "100%",
                      alignSelf: "center",
                      marginTop: 24,
                    }}
                  >
                    <ThemedText
                      style={{
                        borderBottomColor:
                          Colors[colorScheme ?? "light"].textSub,
                        borderBottomWidth: 1,
                        color: Colors[colorScheme ?? "light"].textSub,
                        padding: 4,
                        width: "100%",
                      }}
                    >
                      {t("operation.details.nerdInformation.system.title")}
                    </ThemedText>

                    <View style={styles.extendedInformationLine}>
                      <ThemedText>
                        {t(
                          "operation.details.nerdInformation.system.dataOrigin",
                        )}
                      </ThemedText>
                      <ThemedText style={{ opacity: 0.5 }}>
                        {t(
                          "assets.serviceOrigin." +
                            operation.system.serviceOrigin,
                        )}
                      </ThemedText>
                    </View>
                    <View style={styles.extendedInformationLine}>
                      <ThemedText>
                        {t(
                          "operation.details.nerdInformation.system.firstSeen",
                        )}
                      </ThemedText>
                      <ThemedText style={{ opacity: 0.5 }}>
                        {operation.system.firstSeen
                          ? getDate(operation.system.firstSeen, true)
                          : "---"}
                      </ThemedText>
                    </View>
                    <View style={styles.extendedInformationLine}>
                      <ThemedText>
                        {t(
                          "operation.details.nerdInformation.system.lastUpdate",
                        )}
                      </ThemedText>
                      <ThemedText style={{ opacity: 0.5 }}>
                        {operation.system.lastUpdate
                          ? getDate(operation.system.lastUpdate, true)
                          : "---"}
                      </ThemedText>
                    </View>
                    <View style={styles.extendedInformationLine}>
                      <ThemedText>
                        {t("operation.details.nerdInformation.system.lastSeen")}
                      </ThemedText>
                      <ThemedText style={{ opacity: 0.5 }}>
                        {operation.system.lastSeen
                          ? getDate(operation.system.lastSeen, true)
                          : "---"}
                      </ThemedText>
                    </View>
                  </View>

                  <View
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
                      maxWidth: 1000,
                      width: "100%",
                      alignSelf: "center",
                      marginTop: 24,
                    }}
                  >
                    <ThemedText
                      style={{
                        borderBottomColor:
                          Colors[colorScheme ?? "light"].textSub,
                        borderBottomWidth: 1,
                        color: Colors[colorScheme ?? "light"].textSub,
                        padding: 4,
                        width: "100%",
                      }}
                    >
                      {t("operation.details.nerdInformation.id.title")}
                    </ThemedText>

                    <View>
                      <ThemedText>
                        {t("operation.details.nerdInformation.id.uuid")}
                      </ThemedText>
                      <ThemedText style={{ opacity: 0.5 }} selectable={true}>
                        {operation.uuid}
                      </ThemedText>
                    </View>
                    {operation.system.serviceOrigin ===
                      ServiceOriginEnum.LA_WASTL_PUB && (
                      <>
                        <View>
                          <ThemedText>
                            {t(
                              "operation.details.nerdInformation.id.lowerAustriaWastlPubId",
                            )}
                          </ThemedText>
                          <ThemedText
                            style={{ opacity: 0.5 }}
                            selectable={true}
                          >
                            {operation.externalIds.lowerAustriaWastlPubId}
                          </ThemedText>
                        </View>
                        <View>
                          <ThemedText>
                            {t(
                              "operation.details.nerdInformation.id.lowerAustriaSysId",
                            )}
                          </ThemedText>
                          <ThemedText
                            style={{ opacity: 0.5 }}
                            selectable={true}
                          >
                            {operation.externalIds.lowerAustriaSysId}
                          </ThemedText>
                        </View>
                        <View>
                          <ThemedText>
                            {t(
                              "operation.details.nerdInformation.id.lowerAustriaId",
                            )}
                          </ThemedText>
                          <ThemedText
                            style={{ opacity: 0.5 }}
                            selectable={true}
                          >
                            {operation.externalIds.lowerAustriaId}
                          </ThemedText>
                        </View>
                      </>
                    )}
                    {operation.system.serviceOrigin ===
                      ServiceOriginEnum.BL_LSZ_PUB && (
                      <>
                        <View>
                          <ThemedText>
                            {t(
                              "operation.details.nerdInformation.id.burgenlandId",
                            )}
                          </ThemedText>
                          <ThemedText
                            style={{ opacity: 0.5 }}
                            selectable={true}
                          >
                            {operation.externalIds.burgenlandId}
                          </ThemedText>
                        </View>
                      </>
                    )}
                    {operation.system.serviceOrigin ===
                      ServiceOriginEnum.TYROL_LFS_APP && (
                      <>
                        <View>
                          <ThemedText>
                            {t(
                              "operation.details.nerdInformation.id.tyrolEventId",
                            )}
                          </ThemedText>
                          <ThemedText
                            style={{ opacity: 0.5 }}
                            selectable={true}
                          >
                            {operation.externalIds.tyrolEventId}
                          </ThemedText>
                        </View>
                      </>
                    )}
                    {operation.system.serviceOrigin ===
                      ServiceOriginEnum.ST_LFV_PUB && (
                      <>
                        <View>
                          <ThemedText>
                            {t("operation.details.nerdInformation.id.styriaId")}
                          </ThemedText>
                          <ThemedText
                            style={{ opacity: 0.5 }}
                            selectable={true}
                          >
                            {operation.externalIds.styriaId}
                          </ThemedText>
                        </View>
                      </>
                    )}
                    {operation.system.serviceOrigin ===
                      ServiceOriginEnum.UA_LFV_PUB && (
                      <>
                        <View>
                          <ThemedText>
                            {t(
                              "operation.details.nerdInformation.id.upperAustriaId",
                            )}
                          </ThemedText>
                          <ThemedText
                            style={{ opacity: 0.5 }}
                            selectable={true}
                          >
                            {operation.externalIds.upperAustriaId}
                          </ThemedText>
                        </View>
                      </>
                    )}
                  </View>
                </>
              )}
            </View>
          </ScrollView>
        ) : (
          <View
            style={{
              flex: 1,
              justifyContent: "center",
              alignItems: "center",
              marginBottom: dynamicSide.bottom + 50,
              gap: 10,
            }}
          >
            {/* TODO: Icon */}
            <ThemedText
              style={{
                color: Colors[colorScheme ?? "light"].text,
                fontSize: 16,
              }}
            >
              {t("common.customError.operationNotFound")}
            </ThemedText>
          </View>
        )}
      </ThemedView>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  extendedInformationLine: {
    display: "flex",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    position: "relative",
  },
  extendedInformationLineDescription: {
    opacity: 0.5,
  },
  extendedInformationIcon: {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    width: 36,
    height: 30,
    justifyContent: "center",
  },
});
