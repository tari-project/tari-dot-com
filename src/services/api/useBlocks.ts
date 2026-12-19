import { useQuery } from '@tanstack/react-query';

export const BLOCKS_KEY = ['blocks'];
const address = 'https://textexplore.tari.com';

interface Blocks {
    height: string;
    timestamp: string;
    outputs: number;
    totalCoinbaseXtm: string;
    numCoinbases: number;
    numOutputsNoCoinbases: number;
    numInputs: number;
    powAlgo: string;
}

interface Headers {
    height: string;
    timestamp: string;
}

interface BlocksStats {
    stats: Blocks[];
    headers: Headers[];
}

export interface BlockData {
    id: string;
    minersSolved: number;
    reward?: number; // XTM reward amount
    timeAgo: string;
    isSolved?: boolean;
    blocks?: number;
    isFirstEntry?: boolean;
}

async function fetchBlockStats(): Promise<BlocksStats> {
    const response = await fetch(`${address}/?json`);

    if (!response.ok) {
        throw new Error('Failed to fetch blocks');
    }

    return response.json();
}

export function mapBlocksResponse(blocks: unknown): BlockData[] {
    if (typeof blocks !== 'object' || blocks === null || !Array.isArray((blocks as BlocksStats).stats)) {
        return [];
    }
    return (blocks as BlocksStats).stats.slice(0, 10).map((block) => {
        const rawCoinbase =
            typeof block.totalCoinbaseXtm === 'string'
                ? block.totalCoinbaseXtm
                : typeof block.totalCoinbaseXtm === 'number' && Number.isFinite(block.totalCoinbaseXtm)
                  ? String(block.totalCoinbaseXtm)
                  : '';
        const wholePart = rawCoinbase.split('.')[0]?.replace(/,/g, '').trim() ?? '';
        const parsedReward = wholePart ? Number.parseInt(wholePart, 10) : Number.NaN;

        return {
            id: block.height,
            minersSolved: block.numCoinbases,
            reward: Number.isFinite(parsedReward) ? parsedReward : undefined,
            timeAgo: block.timestamp,
            blocks: block.numOutputsNoCoinbases,
            isSolved: false,
        };
    });
}

export function useBlocks() {
    return useQuery<BlockData[]>({
        queryKey: BLOCKS_KEY,
        queryFn: async () => {
            const blocks = await fetchBlockStats();
            return mapBlocksResponse(blocks);
        },
        refetchOnWindowFocus: true,
        refetchInterval: 30000,
    });
}
