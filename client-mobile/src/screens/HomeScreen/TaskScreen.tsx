import React, { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    FlatList,
    Modal,
    ActivityIndicator,
    ScrollView,
    TextInput,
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
import { SafeAreaView } from "react-native-safe-area-context";

import { styles } from "../../styling/Page/taskStyles";
import AppCalendarModal from "../../components/ui/AppCalendarModal";
import CreateActionCard from "../../components/ui/CreateActionCard";
import AnimatedProgressRing from "../../components/ui/AnimatedProgressRing";
import { SkeletonBlock, SkeletonPulse } from "../../components/ui/Skeleton";
import TopToast from "../../components/TopToast";
import BannerAdCard from "../../components/ads/BannerAdCard";
import { useAuthStore } from "../../store/authStore";
import { Task, type TasksResponse } from "../../api/tasks";
import {
    getTaskLoggedDateScope,
    useTaskLoggedDatesMonthQuery,
    useTasksQuery,
} from "../../hooks/queries/useTasksQuery";
import { queryKeys } from "../../hooks/queries/queryKeys";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useAddTaskMutation,
    useDeleteTaskMutation,
    useEditTaskMutation,
    useUpdateTaskMutation,
} from "../../hooks/mutations/useTaskMutation";
import { colors } from "../../styling/theme";
import { AD_UNIT_IDS } from "../../config/ads";
import { useThemeStore } from "../../store/themeStore";
import { getLocalDateKey } from "../../utils/date";
import { syncLoggedDatesMonthCache } from "../../utils/loggedDatesCache";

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

type TaskRowProps = {
    item: Task;
    isMutating: boolean;
    onDelete: (taskId: string, taskTitle: string) => void;
    onEdit: (task: Task) => void;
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
const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const DATE_STRIP_SIDE_DAYS = 14;
const DATE_STRIP_DAY_WIDTH = 50;
const DATE_STRIP_DAY_GAP = 8;
const DATE_STRIP_HORIZONTAL_PADDING = 10;

const isSameDate = (left: Date, right: Date) => getLocalDateKey(left) === getLocalDateKey(right);

const parseDateKey = (dateKey: string) => {
    const [year, month, day] = dateKey.split("-").map(Number);
    return new Date(year, month - 1, day);
};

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

const shiftMonth = (date: Date, numberOfMonths: number) =>
    new Date(date.getFullYear(), date.getMonth() + numberOfMonths, 1);

const DEFAULT_TASK_ICON: IoniconName = "checkmark-done-outline";

const getTaskIconName = (task: Task): IoniconName => {
    const value = task.title.toLowerCase();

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
    onEdit,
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
            <View style={[styles.taskCard, item.status && styles.taskDone]}>
                <TouchableOpacity
                    style={[
                        styles.checkButton,
                        item.status && styles.checkButtonDone,
                        isMutating && styles.checkButtonMuted,
                    ]}
                    onPress={handlePress}
                    disabled={item.id.startsWith("temp-")}
                    activeOpacity={0.78}
                    accessibilityRole="button"
                    accessibilityLabel={item.status ? "Mark task pending" : "Mark task finished"}
                >
                    <Animated.View style={[styles.checkButtonFill, animatedFillStyle]} />
                    {item.status ? (
                        <Animated.View style={animatedCheckStyle}>
                            <Ionicons name="checkmark" size={19} color={colors.onAccent} />
                        </Animated.View>
                    ) : null}
                </TouchableOpacity>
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
                    onPress={() => onEdit(item)}
                    disabled={isMutating}
                    activeOpacity={0.72}
                    accessibilityRole="button"
                    accessibilityLabel="Edit task"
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
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);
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
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);
    const [editingTask, setEditingTask] = useState<Task | null>(null);
    const [editTitle, setEditTitle] = useState("");
    const [mutatingTaskId, setMutatingTaskId] = useState<string | null>(null);
    const pendingToggleIdsRef = React.useRef<Set<string>>(new Set());
    const [pendingToggleIds, setPendingToggleIds] = useState<Set<string>>(() => new Set());
    const toggleWriteChainsRef = React.useRef<Map<string, Promise<void>>>(new Map());
    const toggleVersionsRef = React.useRef<Map<string, number>>(new Map());
    const confirmedToggleStatusRef = React.useRef<Map<string, boolean>>(new Map());

    const currentDateKey = useMemo(() => getLocalDateKey(today), [today]);
    const selectedDateKey = useMemo(() => getLocalDateKey(selectedDate), [selectedDate]);
    const visibleMonthKey = useMemo(
        () => getLocalDateKey(visibleCalendarMonth).slice(0, 7),
        [visibleCalendarMonth]
    );
    const tasksQuery = useTasksQuery(selectedDateKey, currentDateKey);
    const taskLoggedDatesQuery = useTaskLoggedDatesMonthQuery(
        visibleMonthKey,
        isCalendarVisible
    );
    const addTaskMutation = useAddTaskMutation();
    const updateTaskMutation = useUpdateTaskMutation();
    const deleteTaskMutation = useDeleteTaskMutation();
    const editTaskMutation = useEditTaskMutation();
    const tasks = tasksQuery.data?.tasks ?? [];
    const completedCount = tasks.filter((task) => task.status).length;
    const progressPercent = tasks.length > 0
        ? Math.round((completedCount / tasks.length) * 100)
        : 0;
    const loadingTasks = tasksQuery.isLoading;
    const weekDays = useMemo(
        () => getWeekDays(selectedDate, today),
        [selectedDate, today]
    );
    const headerTitle = getHeaderTitle(selectedDate, today);
    const headerDate = getHeaderDate(selectedDate);
    const datePillLabel = getDatePillLabel(selectedDate, today);
    const canCreateTask = Boolean(token);
    const highlightedTaskDateKeys = useMemo(() => {
        const dates = new Set(taskLoggedDatesQuery.data?.dates ?? []);
        if (completedCount > 0) {
            dates.add(selectedDateKey);
        } else {
            dates.delete(selectedDateKey);
        }

        return Array.from(dates).sort();
    }, [completedCount, selectedDateKey, taskLoggedDatesQuery.data?.dates]);

    const visibleTasks = useMemo(() => {
        if (taskFilter === "active") {
            return tasks.filter((task) => !task.status);
        }

        if (taskFilter === "finished") {
            return tasks.filter((task) => task.status);
        }

        return tasks;
    }, [taskFilter, tasks]);

    useRefreshOnFocus(tasksQuery.refetch, Boolean(token));

    useEffect(() => {
        if (!userId || !tasksQuery.data) {
            return;
        }

        syncLoggedDatesMonthCache(
            queryClient,
            queryKeys.tasks.loggedDatesMonth(selectedDateKey.slice(0, 7)),
            userId,
            getTaskLoggedDateScope(),
            selectedDateKey,
            completedCount > 0
        );
    }, [
        completedCount,
        queryClient,
        selectedDateKey,
        tasksQuery.data,
        userId,
    ]);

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

    const handleCreateTask = (title: string, _description: string) => {
        if (!title.trim() || !token) return;

        const taskTitle = title.trim();
        const pendingId = `temp-${Date.now()}`;
        const tasksQueryKey = queryKeys.tasks.byDate(selectedDateKey);
        const optimisticTask: Task = {
            id: pendingId,
            title: taskTitle,
            status: false,
            userId: userId ?? "",
            createdAt: new Date().toISOString(),
            completedAt: null,
        };

        queryClient.setQueryData<TasksResponse>(tasksQueryKey, (currentData) => ({
            success: true,
            message: currentData?.message ?? "Task created locally",
            tasks: [...(currentData?.tasks ?? []), optimisticTask],
        }));

        void (async () => {
            try {
                const response = await addTaskMutation.mutateAsync({ title: taskTitle });
                if (!response.success) {
                    throw new Error(response.message || "Failed to create task");
                }
                setToastMsg(`Task "${taskTitle}" created.`);
            } catch (error) {
                queryClient.setQueryData<TasksResponse>(tasksQueryKey, (currentData) => ({
                    success: currentData?.success ?? true,
                    message: currentData?.message ?? "Task creation rolled back",
                    tasks: (currentData?.tasks ?? []).filter((task) => task.id !== pendingId),
                }));
                setToastMsg(error instanceof Error ? error.message : "Failed to create task");
            }
        })();
    };

    const handleToggleTask = (taskToToggle: Task) => {
        if (!token) return;

        if (selectedDateKey !== currentDateKey) {
            setToastMsg("Past task history is read-only");
            return;
        }

        if (taskToToggle.id.startsWith("temp-")) {
            setToastMsg("Please wait for task sync");
            return;
        }

        const tasksQueryKey = queryKeys.tasks.byDate(selectedDateKey);
        const cachedTask = queryClient
            .getQueryData<TasksResponse>(tasksQueryKey)
            ?.tasks.find((task) => task.id === taskToToggle.id);
        const currentStatus = cachedTask?.status ?? taskToToggle.status;
        const nextStatus = !currentStatus;
        const taskId = taskToToggle.id;
        const nextVersion = (toggleVersionsRef.current.get(taskId) ?? 0) + 1;

        toggleVersionsRef.current.set(taskId, nextVersion);
        if (!confirmedToggleStatusRef.current.has(taskId)) {
            confirmedToggleStatusRef.current.set(taskId, currentStatus);
        }

        queryClient.setQueryData<TasksResponse>(
            tasksQueryKey,
            (currentData) => updateTaskInResponse(
                currentData,
                taskId,
                (task) => ({ ...task, status: nextStatus })
            )
        );
        setTaskTogglePending(taskId, true);

        const previousWrite = toggleWriteChainsRef.current.get(taskId) ?? Promise.resolve();
        const write = previousWrite.then(async () => {
            try {
                const response = await updateTaskMutation.mutateAsync({
                    taskId,
                    status: nextStatus,
                    date: selectedDateKey,
                    currentDate: currentDateKey,
                    timezoneOffsetMinutes: new Date().getTimezoneOffset(),
                });

                if (!response.success) {
                    throw new Error(response.message || "Failed to update task");
                }

                confirmedToggleStatusRef.current.set(taskId, nextStatus);
            } catch (error) {
                const isLatest = toggleVersionsRef.current.get(taskId) === nextVersion;
                if (isLatest) {
                    const rollbackStatus = confirmedToggleStatusRef.current.get(taskId)
                        ?? currentStatus;
                    queryClient.setQueryData<TasksResponse>(
                        tasksQueryKey,
                        (currentData) => updateTaskInResponse(
                            currentData,
                            taskId,
                            (task) => ({ ...task, status: rollbackStatus })
                        )
                    );
                    confirmedToggleStatusRef.current.delete(taskId);
                    setToastMsg(error instanceof Error ? error.message : "Failed to update task");
                    setTaskTogglePending(taskId, false);
                }
            } finally {
                if (toggleVersionsRef.current.get(taskId) === nextVersion) {
                    setTaskTogglePending(taskId, false);
                    toggleWriteChainsRef.current.delete(taskId);
                }
            }
        });

        toggleWriteChainsRef.current.set(taskId, write);
    };
    const handleDeleteTask = async (taskId: string, taskTitle: string) => {
        setPendingDelete({ id: taskId, title: taskTitle });
    };

    const handleEditTask = (task: Task) => {
        setEditingTask(task);
        setEditTitle(task.title);
    };

    const handleSaveTask = () => {
        if (!editingTask || !editTitle.trim() || editTaskMutation.isPending) return;
        const originalTask = editingTask;
        const nextTitle = editTitle.trim();
        const tasksQueryKey = queryKeys.tasks.byDate(selectedDateKey);

        queryClient.setQueryData<TasksResponse>(tasksQueryKey, (currentData) =>
            updateTaskInResponse(currentData, originalTask.id, (task) => ({ ...task, title: nextTitle }))
        );
        setEditingTask(null);

        void (async () => {
            try {
                const response = await editTaskMutation.mutateAsync({
                    taskId: originalTask.id,
                    title: nextTitle,
                });
                if (!response.success) throw new Error(response.message || "Failed to update task");
                setToastMsg("Task updated.");
            } catch (error) {
                queryClient.setQueryData<TasksResponse>(tasksQueryKey, (currentData) =>
                    updateTaskInResponse(currentData, originalTask.id, () => originalTask)
                );
                setToastMsg(error instanceof Error ? error.message : "Failed to update task");
            }
        })();
    };

    const handleOpenCalendar = () => {
        setVisibleCalendarMonth(
            new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
        );
        setIsCalendarVisible(true);
    };

    const handleSelectCalendarDate = (dateKey: string) => {
        const date = parseDateKey(dateKey);
        setSelectedDate(date);
        setVisibleCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1));
        setIsCalendarVisible(false);
    };

    const handleJumpToToday = () => {
        setSelectedDate(today);
        setVisibleCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1));
        setIsCalendarVisible(false);
    };

    const confirmDeleteTask = () => {
        if (!token || !pendingDelete) return;

        const taskToDelete = pendingDelete;
        const tasksQueryKey = queryKeys.tasks.byDate(selectedDateKey);
        const previousData = queryClient.getQueryData<TasksResponse>(tasksQueryKey);

        queryClient.setQueryData<TasksResponse>(tasksQueryKey, (currentData) => ({
            success: currentData?.success ?? true,
            message: currentData?.message ?? "Task deleted locally",
            tasks: (currentData?.tasks ?? []).filter((task) => task.id !== taskToDelete.id),
        }));
        setPendingDelete(null);

        void (async () => {
            try {
                if (!taskToDelete.id.startsWith("temp-")) {
                    const response = await deleteTaskMutation.mutateAsync(taskToDelete.id);
                    if (!response.success) throw new Error(response.message || "Failed to delete task");
                }
                setToastMsg(`Task "${taskToDelete.title}" deleted.`);
            } catch (error) {
                if (previousData) queryClient.setQueryData(tasksQueryKey, previousData);
                setToastMsg(error instanceof Error ? error.message : "Failed to delete task");
            }
        })();
    };


 

    const renderCreateButton = (openCreateModal: () => void) => {
        const handleOpenCreate = () => {
            if (!canCreateTask) {
                setToastMsg("Tasks are not ready yet.");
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
                accessibilityLabel="Create a new task"
            >
                <Text style={styles.createHabitButtonText}>Create a New Task</Text>
            </TouchableOpacity>
        );
    };

    const renderListHeader = (openCreateModal: () => void) => {
        const handleOpenCreate = () => {
            if (!canCreateTask) {
                setToastMsg("Tasks are not ready yet.");
                return;
            }

            openCreateModal();
        };

        return (
            <View style={styles.listHeader}>
                <View style={styles.topHeader}>
                    <View style={styles.headerLeft}>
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
                            accessibilityLabel="Create a new task"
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
                                style={styles.weekDay}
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
                                accessibilityLabel={`${option.label} tasks`}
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
                                    adjustsFontSizeToFit
                                    minimumFontScale={0.7}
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
                        <Text style={styles.sectionTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>
                            {taskFilter === "finished" ? "FINISHED" : taskFilter === "active" ? "ACTIVE" : "ANYTIME"}
                        </Text>
                    </View>
                    <Text style={styles.sectionCount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>{completedCount}/{tasks.length}</Text>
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
                    <Text style={styles.emptyStateTitle}>Couldn't load tasks</Text>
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
            ? { title: "Nothing finished yet", subtitle: "Check off a task and it'll show up here." }
            : taskFilter === "active"
                ? { title: "All caught up", subtitle: "No active tasks left for this day." }
                : { title: "No tasks here yet", subtitle: "Create your first task to get started." };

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

    return (
        <SafeAreaView style={styles.container}>
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <CreateActionCard
                title="Create a New Task"
                description="Add a task for today."
                iconName="plus-circle-outline"
                buttonText="Create Task"
                eyebrow="Task Log"
                helperText="Daily task"
                modalTitle="Create a New Task"
                titleLabel="Task"
                titlePlaceholder="Drink 8 cups of water"
                descriptionLabel=""
                descriptionPlaceholder=""
                showDescription={false}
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
                        ListFooterComponent={() => (
                            <>
                                <BannerAdCard enabled unitId={AD_UNIT_IDS.banner} />
                                {renderCreateButton(openCreateModal)}
                            </>
                        )}
                        showsVerticalScrollIndicator={false}
                        extraData={`${taskFilter}-${pendingToggleIds.size}-${mutatingTaskId ?? ""}`}
                        renderItem={({ item }) => (
                            <TaskRow
                                item={item}
                                isMutating={mutatingTaskId === item.id || pendingToggleIds.has(item.id)}
                                onDelete={handleDeleteTask}
                                onEdit={handleEditTask}
                                onToggle={handleToggleTask}
                            />
                        )}
                    />
                )}
            />

            <AppCalendarModal
                visible={isCalendarVisible}
                eyebrow="Task calendar"
                visibleMonth={visibleCalendarMonth}
                selectedDateKey={selectedDateKey}
                highlightedDateKeys={highlightedTaskDateKeys}
                onClose={() => setIsCalendarVisible(false)}
                onPreviousMonth={() => setVisibleCalendarMonth((month) => shiftMonth(month, -1))}
                onNextMonth={() => setVisibleCalendarMonth((month) => shiftMonth(month, 1))}
                onToday={handleJumpToToday}
                onSelectDate={handleSelectCalendarDate}
                selectLabel="Open tasks for"
            />

            <Modal
                visible={!!editingTask}
                transparent
                animationType="fade"
                onRequestClose={() => setEditingTask(null)}
            >
                <View style={styles.deleteBackdrop}>
                    <View style={styles.deleteDialog}>
                        <View style={styles.dialogHeader}>
                            <Text style={styles.deleteTitle}>Edit Task</Text>
                            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close edit task" style={styles.dialogCloseButton} onPress={() => setEditingTask(null)}>
                                <Ionicons name="close" size={21} color={colors.textSecondary} />
                            </TouchableOpacity>
                        </View>
                        <TextInput
                            value={editTitle}
                            onChangeText={setEditTitle}
                            placeholder="Task name"
                            placeholderTextColor={colors.textMuted}
                            style={{ color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, minHeight: 44, marginTop: 12 }}
                        />
                        <View style={styles.editActions}>
                            <TouchableOpacity
                                style={styles.editDeleteButton}
                                onPress={() => {
                                    if (!editingTask) return;
                                    setEditingTask(null);
                                    void handleDeleteTask(editingTask.id, editingTask.title);
                                }}
                            >
                                <Ionicons name="trash-outline" size={17} color={colors.danger} />
                                <Text style={styles.editDeleteText}>Delete</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.editSaveButton, (!editTitle.trim() || editTaskMutation.isPending) && styles.editButtonDisabled]}
                                onPress={() => void handleSaveTask()}
                                disabled={!editTitle.trim() || editTaskMutation.isPending}
                            >
                                <Text style={styles.editSaveText}>{editTaskMutation.isPending ? "Saving..." : "Save"}</Text>
                            </TouchableOpacity>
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
                        <View style={styles.dialogHeader}>
                            <Text style={styles.deleteTitle}>Delete Task</Text>
                            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close delete task" style={styles.dialogCloseButton} onPress={() => setPendingDelete(null)}>
                                <Ionicons name="close" size={21} color={colors.textSecondary} />
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.deleteMessage}>
                            Delete "{pendingDelete?.title}"?
                        </Text>
                        <View style={styles.deleteActions}>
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
