import React, { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    FlatList,
    Modal,
    ActivityIndicator,
    ScrollView,
    useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSequence,
    withSpring,
    withTiming,
} from "react-native-reanimated";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";

import { styles } from "../../styling/Page/taskStyles";
import CreateActionCard from "../../components/ui/CreateActionCard";
import AnimatedProgressRing from "../../components/ui/AnimatedProgressRing";
import { SkeletonBlock, SkeletonPulse } from "../../components/ui/Skeleton";
import TopToast from "../../components/TopToast";
import { useAuthStore } from "../../store/authStore";
import { Category } from "../../api/categories";
import { Task, type TasksResponse } from "../../api/tasks";
import { useCategoriesQuery, useTasksQuery } from "../../hooks/queries/useTasksQuery";
import { queryKeys } from "../../hooks/queries/queryKeys";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useAddTaskMutation,
    useDeleteTaskMutation,
    useUpdateTaskMutation,
} from "../../hooks/mutations/useTaskMutation";
import { colors } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";
import { getLocalDateKey } from "../../utils/date";

type NavigationProp = NativeStackNavigationProp<any>;
type IoniconName = React.ComponentProps<typeof Ionicons>["name"];
type TaskFilter = "all" | "active" | "finished";

type FilterOption = {
    key: TaskFilter;
    label: string;
    icon: IoniconName;
};

type WeekDay = {
    key: string;
    label: string;
    dateNumber: number;
    date: Date;
    isToday: boolean;
    isSelected: boolean;
};

type CalendarDay = {
    dateKey: string;
    dayNumber: number;
    date: Date;
    isCurrentMonth: boolean;
    isToday: boolean;
    isSelected: boolean;
};

type TaskRowProps = {
    item: Task;
    isMutating: boolean;
    onDelete: (taskId: string, taskTitle: string) => void;
    onToggle: (task: Task) => void;
};

const FILTER_OPTIONS: FilterOption[] = [
    { key: "all", label: "All", icon: "apps-outline" },
    { key: "active", label: "Active", icon: "sunny-outline" },
    { key: "finished", label: "Finished", icon: "checkmark-done-outline" },
];
type IconRule = {
    keywords: string[];
    icon: IoniconName; // not string
};

const ICON_RULES: IconRule[] = [
    { keywords: ["water", "drink", "hydration"], icon: "water-outline" },
    { keywords: ["swim", "pool"], icon: "water-outline" },
    { keywords: ["workout", "exercise", "gym"], icon: "barbell-outline" },
    { keywords: ["meal", "food", "diet", "protein"], icon: "restaurant-outline" },
    { keywords: ["walk", "step", "run"], icon: "footsteps-outline" },
    { keywords: ["sleep", "bed"], icon: "moon-outline" },
    { keywords: ["read", "study"], icon: "book-outline" },
    { keywords: ["weight", "scale", "bmi"], icon: "scale-outline" },
    { keywords: ["heart", "cardio", "pulse"], icon: "heart-outline" },
    { keywords: ["yoga", "stretch", "flexibility"], icon: "body-outline" },
    { keywords: ["meditation", "mindfulness", "breath"], icon: "leaf-outline" },
    { keywords: ["streak", "goal", "target"], icon: "flag-outline" },
    { keywords: ["xp", "level", "achievement", "badge"], icon: "trophy-outline" },
    { keywords: ["coin", "reward", "points"], icon: "wallet-outline" },
    { keywords: ["membership", "bill", "card"], icon: "card-outline" },
    { keywords: ["calendar", "schedule", "plan"], icon: "calendar-outline" },
    { keywords: ["notification", "reminder", "alert"], icon: "notifications-outline" },
    { keywords: ["friend", "community", "social"], icon: "people-outline" },
    { keywords: ["chat", "message", "comment"], icon: "chatbubble-outline" },
    { keywords: ["profile", "account", "user"], icon: "person-outline" },
    { keywords: ["setting", "config", "preference"], icon: "settings-outline" },
    { keywords: ["scan", "camera", "photo"], icon: "camera-outline" },
    { keywords: ["chart", "progress", "stats", "analytics"], icon: "bar-chart-outline" },
    { keywords: ["timer", "time", "duration"], icon: "time-outline" },
    { keywords: ["fire", "calorie", "burn"], icon: "flame-outline" },
    { keywords: ["trek", "trekking", "hike", "hiking"], icon: "trail-sign-outline" },
    { keywords: ["guitar", "music", "practice", "instrument"], icon: "musical-notes-outline" },
    { keywords: ["bike", "cycle", "cycling"], icon: "bicycle-outline" },
];
const WEEKDAY_LABELS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;
const CALENDAR_WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const DATE_STRIP_SIDE_DAYS = 14;
const DATE_STRIP_DAY_WIDTH = 50;
const DATE_STRIP_DAY_GAP = 8;
const DATE_STRIP_HORIZONTAL_PADDING = 10;

const isSameDate = (left: Date, right: Date) => getLocalDateKey(left) === getLocalDateKey(right);

const getWeekDays = (selectedDate: Date, today: Date): WeekDay[] => {
    const start = new Date(selectedDate);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - DATE_STRIP_SIDE_DAYS);

    return Array.from({ length: DATE_STRIP_SIDE_DAYS * 2 + 1 }, (_, index) => {
        const date = new Date(start);
        date.setDate(start.getDate() + index);

        return {
            key: getLocalDateKey(date),
            label: WEEKDAY_LABELS[date.getDay()],
            dateNumber: date.getDate(),
            date,
            isToday: isSameDate(date, today),
            isSelected: isSameDate(date, selectedDate),
        };
    });
};

const getHeaderTitle = (selectedDate: Date, today: Date) => {
    if (isSameDate(selectedDate, today)) {
        return "TODAY";
    }

    return WEEKDAY_LABELS[selectedDate.getDay()];
};

const getHeaderDate = (date: Date) => `${MONTH_LABELS[date.getMonth()]} ${date.getDate()}`;

const getDatePillLabel = (selectedDate: Date, today: Date) => {
    if (isSameDate(selectedDate, today)) {
        return "Today";
    }

    return `${MONTH_LABELS[selectedDate.getMonth()]} ${selectedDate.getDate()}`;
};

const formatCalendarMonthLabel = (date: Date) =>
    date.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
    });

const shiftMonth = (date: Date, numberOfMonths: number) =>
    new Date(date.getFullYear(), date.getMonth() + numberOfMonths, 1);

const getCalendarDays = (
    visibleMonth: Date,
    selectedDate: Date,
    today: Date
): CalendarDay[] => {
    const monthStart = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
    const gridStart = new Date(monthStart);
    gridStart.setDate(monthStart.getDate() - monthStart.getDay());

    return Array.from({ length: 42 }, (_, index) => {
        const date = new Date(gridStart);
        date.setDate(gridStart.getDate() + index);

        return {
            dateKey: getLocalDateKey(date),
            dayNumber: date.getDate(),
            date,
            isCurrentMonth: date.getMonth() === visibleMonth.getMonth(),
            isToday: isSameDate(date, today),
            isSelected: isSameDate(date, selectedDate),
        };
    });
};

const DEFAULT_TASK_ICON: IoniconName = "checkmark-done-outline";

const getTaskIconName = (task: Task): IoniconName => {
    const value = `${task.title} ${task.description ?? ""}`.toLowerCase();

    for (const rule of ICON_RULES) {
        if (rule.keywords.some((keyword) => value.includes(keyword))) {
            return rule.icon;
        }
    }

    return DEFAULT_TASK_ICON;
};
const updateTaskInResponse = (
    data: TasksResponse | undefined,
    taskId: string,
    updateTask: (task: Task) => Task
): TasksResponse | undefined => {
    if (!data) return data;

    return {
        ...data,
        tasks: data.tasks.map((task) => (
            task.id === taskId ? updateTask(task) : task
        )),
    };
};

const TaskRow = memo(function TaskRow({
    item,
    isMutating,
    onDelete,
    onToggle,
}: TaskRowProps) {
    useThemeStore((state) => state.scheme);
    const scale = useSharedValue(1);
    const fillOpacity = useSharedValue(item.status ? 1 : 0);
    const iconName = getTaskIconName(item);
    const statusLabel = item.status ? "Finished" : "Pending";
    const animatedCheckStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));
    const animatedFillStyle = useAnimatedStyle(() => ({
        opacity: fillOpacity.value,
    }));

    useEffect(() => {
        fillOpacity.value = withTiming(item.status ? 1 : 0, { duration: 150 });
    }, [fillOpacity, item.status]);

    const handlePress = () => {
        scale.value = withSequence(
            withTiming(0.88, { duration: 90 }),
            withSpring(1, { damping: 12, stiffness: 300 })
        );
        void Haptics.selectionAsync();
        onToggle(item);
    };

    return (
        <View style={styles.taskTimelineRow}>
            <TouchableOpacity
                style={[
                    styles.checkButton,
                    item.status && styles.checkButtonDone,
                    isMutating && styles.checkButtonMuted,
                ]}
                onPress={handlePress}
                disabled={isMutating || item.id.startsWith("temp-")}
                activeOpacity={0.78}
                accessibilityRole="button"
                accessibilityLabel={item.status ? "Mark habit pending" : "Mark habit finished"}
            >
                <Animated.View style={[styles.checkButtonFill, animatedFillStyle]} />
                {item.status ? (
                    <Animated.View style={animatedCheckStyle}>
                        <Ionicons name="checkmark" size={19} color={colors.onAccent} />
                    </Animated.View>
                ) : null}
            </TouchableOpacity>

            <View style={[styles.taskCard, item.status && styles.taskDone]}>
                <View style={styles.taskIconBox}>
                    <Ionicons
                        name={iconName}
                        size={24}
                        color={item.status ? colors.textMuted : colors.textSecondary}
                    />
                </View>

                <View style={styles.taskCopy}>
                    <Text
                        numberOfLines={2}
                        style={[styles.taskName, item.status && styles.taskNameDone]}
                    >
                        {item.title}
                    </Text>
                    <View style={styles.taskStatusRow}>
                        <Ionicons
                            name={item.status ? "checkmark" : "time-outline"}
                            size={13}
                            color={item.status ? colors.textMuted : colors.accent}
                        />
                        <Text style={[styles.taskStatusText, item.status && styles.taskStatusTextDone]}>
                            {statusLabel}
                        </Text>
                    </View>
                </View>

                <TouchableOpacity
                    style={styles.taskMoreButton}
                    onPress={() => onDelete(item.id, item.title)}
                    disabled={isMutating}
                    activeOpacity={0.72}
                    accessibilityRole="button"
                    accessibilityLabel="Delete habit"
                    hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                >
                    <Ionicons name="ellipsis-horizontal" size={18} color={colors.textMuted} />
                </TouchableOpacity>
            </View>
        </View>
    );
});

function TaskRowSkeleton() {
    return (
        <SkeletonPulse style={styles.skeletonRow}>
            <SkeletonBlock style={styles.skeletonCheck} radius={19} />
            <View style={styles.skeletonCard}>
                <SkeletonBlock style={styles.skeletonIconBox} radius={12} />
                <View style={styles.skeletonCopy}>
                    <SkeletonBlock style={styles.skeletonLineWide} />
                    <SkeletonBlock style={styles.skeletonLineNarrow} />
                </View>
            </View>
        </SkeletonPulse>
    );
}

export default function TaskScreen() {
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<any>();
    const categoryIdFromRoute = route.params?.categoryId;
    const token = useAuthStore((state) => state.accessToken);
    const queryClient = useQueryClient();
    const { width: screenWidth } = useWindowDimensions();
    const weekStripRef = React.useRef<ScrollView>(null);
    const today = useMemo(() => new Date(), []);

    const [selectedDate, setSelectedDate] = useState(today);
    const [visibleCalendarMonth, setVisibleCalendarMonth] = useState(
        () => new Date(today.getFullYear(), today.getMonth(), 1)
    );
    const [isCalendarVisible, setIsCalendarVisible] = useState(false);
    const [taskFilter, setTaskFilter] = useState<TaskFilter>("all");
    const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(categoryIdFromRoute || null);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);
    const [mutatingTaskId, setMutatingTaskId] = useState<string | null>(null);
    const pendingToggleIdsRef = React.useRef<Set<string>>(new Set());
    const [pendingToggleIds, setPendingToggleIds] = useState<Set<string>>(() => new Set());

    const categoriesQuery = useCategoriesQuery();
    const currentDateKey = useMemo(() => getLocalDateKey(today), [today]);
    const selectedDateKey = useMemo(() => getLocalDateKey(selectedDate), [selectedDate]);
    const tasksQuery = useTasksQuery(selectedCategoryId, selectedDateKey, currentDateKey);
    const addTaskMutation = useAddTaskMutation();
    const updateTaskMutation = useUpdateTaskMutation();
    const deleteTaskMutation = useDeleteTaskMutation();
    const categories = useMemo(function () {
        return categoriesQuery.data?.categories ?? [];
    }, [categoriesQuery.data?.categories]);
    const tasks = tasksQuery.data?.tasks ?? [];
    const selectedCategory = categories.find((category: Category) => category.id === selectedCategoryId);
    const completedCount = tasks.filter((task) => task.status).length;
    const progressPercent = tasks.length > 0
        ? Math.round((completedCount / tasks.length) * 100)
        : 0;
    const loadingCategories = categoriesQuery.isLoading;
    const loadingTasks = tasksQuery.isLoading;
    const weekDays = useMemo(
        () => getWeekDays(selectedDate, today),
        [selectedDate, today]
    );
    const headerTitle = getHeaderTitle(selectedDate, today);
    const headerDate = getHeaderDate(selectedDate);
    const datePillLabel = getDatePillLabel(selectedDate, today);
    const calendarDays = useMemo(
        () => getCalendarDays(visibleCalendarMonth, selectedDate, today),
        [selectedDate, today, visibleCalendarMonth]
    );
    const canCreateTask = Boolean(token && selectedCategoryId);

    const visibleTasks = useMemo(() => {
        if (taskFilter === "active") {
            return tasks.filter((task) => !task.status);
        }

        if (taskFilter === "finished") {
            return tasks.filter((task) => task.status);
        }

        return tasks;
    }, [taskFilter, tasks]);

    useRefreshOnFocus(categoriesQuery.refetch, Boolean(token));
    useRefreshOnFocus(tasksQuery.refetch, Boolean(token && selectedCategoryId));

    useEffect(() => {
        const selectedIndex = weekDays.findIndex((day) => day.isSelected);

        if (selectedIndex < 0 || screenWidth <= 0) {
            return;
        }

        const selectedCenter =
            DATE_STRIP_HORIZONTAL_PADDING +
            selectedIndex * (DATE_STRIP_DAY_WIDTH + DATE_STRIP_DAY_GAP) +
            DATE_STRIP_DAY_WIDTH / 2;
        const targetX = Math.max(0, selectedCenter - screenWidth / 2);
        const frame = requestAnimationFrame(() => {
            weekStripRef.current?.scrollTo({ x: targetX, animated: true });
        });

        return () => cancelAnimationFrame(frame);
    }, [screenWidth, selectedDateKey, weekDays]);

    useEffect(() => {
        if (selectedCategoryId && categories.some((category) => category.id === selectedCategoryId)) {
            return;
        }

        if (categories.length > 0) {
            setSelectedCategoryId(categories[0].id);
        }
    }, [categories, selectedCategoryId]);

    const setTaskTogglePending = useCallback((taskId: string, isPending: boolean) => {
        const nextPendingToggleIds = new Set(pendingToggleIdsRef.current);

        if (isPending) {
            nextPendingToggleIds.add(taskId);
        } else {
            nextPendingToggleIds.delete(taskId);
        }

        pendingToggleIdsRef.current = nextPendingToggleIds;
        setPendingToggleIds(nextPendingToggleIds);
    }, []);

    const handleCreateTask = async (title: string, description: string) => {
        if (!title.trim() || !selectedCategoryId || !token) return;

        const pendingId = `create-${Date.now()}`;

        try {
            setMutatingTaskId(pendingId);
            const response = await addTaskMutation.mutateAsync({
                title: title.trim(),
                description: description.trim(),
                categoryId: selectedCategoryId,
            });
            if (response.success) {
                setToastMsg(`Habit "${title}" created.`);
            } else {
                setToastMsg(response.message || "Failed to create habit");
            }
        } catch (error) {
            setToastMsg("Failed to create habit");
        } finally {
            setMutatingTaskId(null);
        }
    };

    const handleToggleTask = (taskToToggle: Task) => {
        if (!token || !selectedCategoryId) return;

        if (taskToToggle.id.startsWith("temp-")) {
            setToastMsg("Please wait for habit sync");
            return;
        }

        if (pendingToggleIdsRef.current.has(taskToToggle.id)) {
            return;
        }

        const nextStatus = !taskToToggle.status;
        const tasksQueryKey = queryKeys.tasks.byCategory(selectedCategoryId, selectedDateKey);

        setTaskTogglePending(taskToToggle.id, true);
        void queryClient.cancelQueries({ queryKey: tasksQueryKey });
        queryClient.setQueryData<TasksResponse>(
            tasksQueryKey,
            (currentData) => updateTaskInResponse(
                currentData,
                taskToToggle.id,
                (task) => ({ ...task, status: nextStatus })
            )
        );

        void (async () => {
            try {
                const response = await updateTaskMutation.mutateAsync({
                    taskId: taskToToggle.id,
                    status: nextStatus,
                    date: selectedDateKey,
                    currentDate: currentDateKey,
                });

                if (!response.success) {
                    queryClient.setQueryData<TasksResponse>(
                        tasksQueryKey,
                        (currentData) => updateTaskInResponse(
                            currentData,
                            taskToToggle.id,
                            () => taskToToggle
                        )
                    );
                    setToastMsg(response.message || "Failed to update habit");
                }
            } catch (error) {
                queryClient.setQueryData<TasksResponse>(
                    tasksQueryKey,
                    (currentData) => updateTaskInResponse(
                        currentData,
                        taskToToggle.id,
                        () => taskToToggle
                    )
                );
                setToastMsg("Failed to update habit");
            } finally {
                setTaskTogglePending(taskToToggle.id, false);
            }
        })();
    };

    const handleDeleteTask = async (taskId: string, taskTitle: string) => {
        setPendingDelete({ id: taskId, title: taskTitle });
    };

    const handleOpenCalendar = () => {
        setVisibleCalendarMonth(
            new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
        );
        setIsCalendarVisible(true);
    };

    const handleSelectCalendarDate = (date: Date) => {
        setSelectedDate(date);
        setVisibleCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1));
        setIsCalendarVisible(false);
    };

    const handleJumpToToday = () => {
        setSelectedDate(today);
        setVisibleCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1));
        setIsCalendarVisible(false);
    };

    const confirmDeleteTask = async () => {
        if (!token || !pendingDelete) return;

        const taskToDelete = pendingDelete;

        setMutatingTaskId(taskToDelete.id);

        try {
            if (!taskToDelete.id.startsWith("temp-")) {
                const response = await deleteTaskMutation.mutateAsync(taskToDelete.id);
                if (!response.success) {
                    setToastMsg(response.message || "Failed to delete habit");
                    return;
                }
            }

            setToastMsg(`Habit "${taskToDelete.title}" deleted.`);
        } catch (error) {
            setToastMsg("Failed to delete habit");
        } finally {
            setPendingDelete(null);
            setMutatingTaskId(null);
        }
    };


 

    const renderCreateButton = (openCreateModal: () => void) => {
        const handleOpenCreate = () => {
            if (!canCreateTask) {
                setToastMsg("No task category available yet.");
                return;
            }

            openCreateModal();
        };

        return (
            <TouchableOpacity
                style={styles.createHabitButton}
                onPress={handleOpenCreate}
                activeOpacity={0.86}
                accessibilityRole="button"
                accessibilityLabel="Create a new habit"
            >
                <Text style={styles.createHabitButtonText}>Create a New Habit</Text>
            </TouchableOpacity>
        );
    };

    const renderListHeader = (openCreateModal: () => void) => {
        const handleOpenCreate = () => {
            if (!canCreateTask) {
                setToastMsg("No task category available yet.");
                return;
            }

            openCreateModal();
        };

        return (
            <View style={styles.listHeader}>
                <View style={styles.topHeader}>
                    <View style={styles.headerLeft}>
                        {categoryIdFromRoute ? (
                            <TouchableOpacity
                                style={styles.backButton}
                                onPress={() => navigation.goBack()}
                                activeOpacity={0.74}
                                accessibilityRole="button"
                                accessibilityLabel="Go back"
                            >
                                <Ionicons name="chevron-back" size={22} color={colors.text} />
                            </TouchableOpacity>
                        ) : null}

                        <View style={styles.headerCopy}>
                            <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
                                {headerTitle}
                            </Text>
                            <Text style={styles.headerDate} numberOfLines={1} ellipsizeMode="tail">
                                {headerDate}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.topActions}>
                        <TouchableOpacity
                            style={styles.headerDatePill}
                            onPress={handleOpenCalendar}
                            activeOpacity={0.84}
                            accessibilityRole="button"
                            accessibilityLabel="Open task calendar"
                        >
                            <Ionicons name="calendar-outline" size={14} color={colors.accent} />
                            <Text style={styles.headerDatePillText} numberOfLines={1} ellipsizeMode="tail">
                                {datePillLabel}
                            </Text>
                            <Ionicons name="chevron-down" size={13} color={colors.textMuted} />
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.headerAddButton}
                            onPress={handleOpenCreate}
                            activeOpacity={0.82}
                            accessibilityRole="button"
                            accessibilityLabel="Create a new habit"
                        >
                            <Ionicons name="add" size={24} color={colors.onAccent} />
                        </TouchableOpacity>
                    </View>
                </View>

                <View style={styles.weekPanel}>
                    <ScrollView
                        ref={weekStripRef}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.weekStripContent}
                    >
                        {weekDays.map((day) => (
                            <TouchableOpacity
                                key={day.key}
                                style={[
                                    styles.weekDay,
                                    day.isToday && styles.weekDayToday,
                                    day.isSelected && styles.weekDaySelected,
                                ]}
                                onPress={() => setSelectedDate(day.date)}
                                activeOpacity={0.8}
                                accessibilityRole="button"
                                accessibilityLabel={`${day.label} ${day.dateNumber}${day.isToday ? ", today" : ""}`}
                            >
                                <Text
                                    style={[
                                        styles.weekLabel,
                                        day.isToday && styles.weekLabelToday,
                                        day.isSelected && styles.weekLabelSelected,
                                    ]}
                                    numberOfLines={1}
                                    ellipsizeMode="tail"
                                >
                                    {day.label}
                                </Text>
                                <View
                                    style={[
                                        styles.weekDateBubble,
                                        day.isToday && styles.weekDateBubbleToday,
                                        day.isSelected && styles.weekDateBubbleSelected,
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.weekDate,
                                            day.isToday && styles.weekDateToday,
                                            day.isSelected && styles.weekDateSelected,
                                        ]}
                                        numberOfLines={1}
                                        ellipsizeMode="tail"
                                    >
                                        {day.dateNumber}
                                    </Text>
                                </View>
                                <View
                                    style={[
                                        styles.weekIndicator,
                                        day.isToday && styles.weekIndicatorToday,
                                        day.isSelected && styles.weekIndicatorSelected,
                                    ]}
                                />
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterRail}
                >
                    {FILTER_OPTIONS.map((option) => {
                        const selected = taskFilter === option.key;

                        return (
                            <TouchableOpacity
                                key={option.key}
                                style={[styles.filterChip, selected && styles.filterChipActive]}
                                onPress={() => setTaskFilter(option.key)}
                                activeOpacity={0.82}
                                accessibilityRole="button"
                                accessibilityLabel={`${option.label} habits`}
                            >
                                {option.key !== "all" ? (
                                    <Ionicons
                                        name={option.icon}
                                        size={16}
                                        color={selected ? colors.onAccent : colors.textMuted}
                                    />
                                ) : null}
                                <Text
                                    style={[styles.filterChipText, selected && styles.filterChipTextActive]}
                                    numberOfLines={1}
                                    ellipsizeMode="tail"
                                >
                                    {option.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>

                <View style={styles.sectionHeaderRow}>
                    <View>
                        <Text style={styles.sectionTitle}>
                            {taskFilter === "finished" ? "FINISHED" : taskFilter === "active" ? "ACTIVE" : "ANYTIME"}
                        </Text>
                        {selectedCategory ? (
                            <Text style={styles.sectionSubtitle} numberOfLines={1}>
                                {selectedCategory.title}
                            </Text>
                        ) : null}
                    </View>
                    <Text style={styles.sectionCount}>{completedCount}/{tasks.length}</Text>
                </View>
            </View>
        );
    };

    const renderEmptyState = () => {
        if (tasksQuery.isError) {
            return (
                <View style={styles.emptyState}>
                    <View style={styles.emptyIconWrap}>
                        <Ionicons name="cloud-offline-outline" size={28} color={colors.textMuted} />
                    </View>
                    <Text style={styles.emptyStateTitle}>Couldn't load habits</Text>
                    <Text style={styles.emptyStateSubtitle}>
                        Reopen this screen to try again.
                    </Text>
                </View>
            );
        }

        if (loadingTasks) {
            return (
                <View>
                    {[0, 1, 2, 3].map((key) => (
                        <TaskRowSkeleton key={`task-skeleton-${key}`} />
                    ))}
                </View>
            );
        }

        const emptyCopy = taskFilter === "finished"
            ? { title: "Nothing finished yet", subtitle: "Check off a habit and it'll show up here." }
            : taskFilter === "active"
                ? { title: "All caught up", subtitle: "No active habits left for this day." }
                : { title: "No habits here yet", subtitle: "Create your first habit to start building a routine." };

        return (
            <View style={styles.emptyState}>
                <View style={styles.emptyIconWrap}>
                    <Ionicons name="leaf-outline" size={28} color={colors.accent} />
                </View>
                <Text style={styles.emptyStateTitle}>{emptyCopy.title}</Text>
                <Text style={styles.emptyStateSubtitle}>{emptyCopy.subtitle}</Text>
            </View>
        );
    };

    if (loadingCategories) {
        return (
            <SafeAreaView style={[styles.container, styles.centered]}>
                <ActivityIndicator color={colors.accent} />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <CreateActionCard
                title="Create a New Habit"
                description={`Add it to ${selectedCategory?.title ?? "today"}.`}
                iconName="plus-circle-outline"
                buttonText="Create Habit"
                eyebrow="Task Log"
                helperText="Daily habit"
                modalTitle="Create a New Habit"
                titleLabel="Habit"
                titlePlaceholder="Drink 8 cups of water"
                descriptionLabel="Notes"
                descriptionPlaceholder="Optional details"
                submitText="Create"
                accentColor={colors.accent}
                onCreate={handleCreateTask}
                renderTrigger={(openCreateModal) => (
                    <FlatList
                        data={loadingTasks || tasksQuery.isError ? [] : visibleTasks}
                        keyExtractor={(item) => item.id}
                        style={styles.logList}
                        contentContainerStyle={styles.taskList}
                        ListHeaderComponent={renderListHeader(openCreateModal)}
                        ListEmptyComponent={renderEmptyState}
                        ListFooterComponent={renderCreateButton(openCreateModal)}
                        showsVerticalScrollIndicator={false}
                        extraData={`${taskFilter}-${pendingToggleIds.size}-${mutatingTaskId ?? ""}`}
                        renderItem={({ item }) => (
                            <TaskRow
                                item={item}
                                isMutating={mutatingTaskId === item.id || pendingToggleIds.has(item.id)}
                                onDelete={handleDeleteTask}
                                onToggle={handleToggleTask}
                            />
                        )}
                    />
                )}
            />

            <Modal
                visible={isCalendarVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsCalendarVisible(false)}
            >
                <View style={styles.calendarBackdrop}>
                    <View style={styles.calendarCard}>
                        <View style={styles.calendarHeader}>
                            <View>
                                <Text style={styles.calendarEyebrow}>Task calendar</Text>
                                <Text style={styles.calendarTitle}>
                                    {formatCalendarMonthLabel(visibleCalendarMonth)}
                                </Text>
                            </View>

                            <TouchableOpacity
                                style={styles.calendarCloseButton}
                                onPress={() => setIsCalendarVisible(false)}
                                activeOpacity={0.78}
                                accessibilityRole="button"
                                accessibilityLabel="Close task calendar"
                                hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                            >
                                <Ionicons name="close" size={20} color={colors.accent} />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.calendarControls}>
                            <TouchableOpacity
                                style={styles.calendarNavButton}
                                onPress={() => setVisibleCalendarMonth((month) => shiftMonth(month, -1))}
                                activeOpacity={0.78}
                                accessibilityRole="button"
                                accessibilityLabel="Previous month"
                            >
                                <Ionicons name="chevron-back" size={18} color={colors.text} />
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.calendarTodayButton}
                                onPress={handleJumpToToday}
                                activeOpacity={0.82}
                                accessibilityRole="button"
                                accessibilityLabel="Go to today"
                            >
                                <Text style={styles.calendarTodayText}>Today</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.calendarNavButton}
                                onPress={() => setVisibleCalendarMonth((month) => shiftMonth(month, 1))}
                                activeOpacity={0.78}
                                accessibilityRole="button"
                                accessibilityLabel="Next month"
                            >
                                <Ionicons name="chevron-forward" size={18} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.calendarWeekdayRow}>
                            {CALENDAR_WEEKDAY_LABELS.map((weekday) => (
                                <Text key={weekday} style={styles.calendarWeekdayText}>
                                    {weekday}
                                </Text>
                            ))}
                        </View>

                        <View style={styles.calendarGrid}>
                            {calendarDays.map((day) => (
                                <TouchableOpacity
                                    key={day.dateKey}
                                    style={[
                                        styles.calendarDay,
                                        !day.isCurrentMonth && styles.calendarDayMuted,
                                        day.isToday && styles.calendarDayToday,
                                        day.isSelected && styles.calendarDaySelected,
                                    ]}
                                    onPress={() => handleSelectCalendarDate(day.date)}
                                    activeOpacity={0.82}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Open tasks for ${day.dateKey}`}
                                >
                                    <Text
                                        style={[
                                            styles.calendarDayText,
                                            !day.isCurrentMonth && styles.calendarDayMutedText,
                                            day.isSelected && styles.calendarDaySelectedText,
                                        ]}
                                        numberOfLines={1}
                                        ellipsizeMode="tail"
                                    >
                                        {day.dayNumber}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={!!pendingDelete}
                transparent
                animationType="fade"
                onRequestClose={() => setPendingDelete(null)}
            >
                <View style={styles.deleteBackdrop}>
                    <View style={styles.deleteDialog}>
                        <Text style={styles.deleteTitle}>Delete Habit</Text>
                        <Text style={styles.deleteMessage}>
                            Delete "{pendingDelete?.title}"?
                        </Text>
                        <View style={styles.deleteActions}>
                            <TouchableOpacity
                                onPress={() => setPendingDelete(null)}
                                style={styles.deleteCancelButton}
                                activeOpacity={0.76}
                            >
                                <Text style={styles.deleteCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={confirmDeleteTask}
                                style={styles.deleteConfirmButton}
                                activeOpacity={0.76}
                            >
                                <Text style={styles.deleteConfirmText}>Delete</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}
