'use client';

import { useEffect, useState } from 'react';
import { Wrapper } from './styles';
import { useBlocks } from '@/services/api/useBlocks';
import { parseBlockTimestampMs } from '@/sites/tari-dot-com/utils/formatting';

interface Props {
    time: string;
}

export default function BlockTimer({ time }: Props) {
    const { data } = useBlocks();
    const [currentTime, setCurrentTime] = useState(time);
    const [seconds, setSeconds] = useState(0);

    useEffect(() => {
        if (data && data[0]?.timeAgo) {
            const startTime = parseBlockTimestampMs(data[0].timeAgo);
            if (startTime !== null) {
                const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
                setSeconds(elapsedSeconds);
            }
        }
    }, [data]);

    useEffect(() => {
        const timer = setInterval(() => {
            setSeconds((prevSeconds) => prevSeconds + 1);
        }, 1000);

        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        const safeSeconds = Math.max(0, seconds);
        const minutes = Math.floor(safeSeconds / 60);
        const remainingSeconds = safeSeconds % 60;

        const formattedTime = `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;

        setCurrentTime(formattedTime);
    }, [seconds]);

    return (
        <Wrapper>
            <span>{currentTime}</span>
        </Wrapper>
    );
}
