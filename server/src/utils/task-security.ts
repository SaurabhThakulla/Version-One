export const isAllowedTaskMutationDate = (
    requestedDate: string | undefined,
    trustedToday: string
) => requestedDate === undefined || requestedDate === trustedToday;
