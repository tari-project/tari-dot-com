import BridgesPage from '@/sites/tari-dot-com/pages/BridgesPage/BridgesPage';
import { Metadata } from 'next';
import { canonicalUrl } from '@/utils/metadata';

export const metadata: Metadata = {
    title: 'Bridges',
    description:
        'Learn about the bridges for wXTM and wTARI, the wrapped versions of the L1 and L2 tokens, respectively.',
    ...canonicalUrl('/bridges'),
};

export default function Page() {
    return <BridgesPage />;
}
