import api from "./axios";

export type ChallengeCadence = "daily" | "weekly";

export type Challenge = {
    id: string;
    cadence: ChallengeCadence;
    title: string;
    description: string;
    target: number;
    progress: number;
    auraReward: number;
    claimed: boolean;
    claimable: boolean;
    periodKey: string;
};

export type ChallengesResponse = {
    success: boolean;
    date: string;
    challenges: Challenge[];
};

export type ChallengeClaimResponse = {
    success: boolean;
    message: string;
    challenge: Challenge;
    auraAwarded: number;
    profile: { xp: number; level: number; xpForNextLevel: number } | null;
};

export async function getChallenges(): Promise<ChallengesResponse> {
    const { data } = await api.get<ChallengesResponse>("/challenges");
    return data;
}

export async function claimChallenge(
    challengeId: string
): Promise<ChallengeClaimResponse> {
    const { data } = await api.post<ChallengeClaimResponse>(
        "/challenges/claim",
        { challengeId }
    );
    return data;
}
