import { Holder, Wrapper, PageTitle } from './styles';
import Pagination from './components/Pagination/Pagination';
import ArticleEntry from './components/ArticleEntry/ArticleEntry';
import NewsletterSection from '@/sites/tari-dot-com/ui/NewsletterSection/NewsletterSection';
import { Update } from '@/services/lib/updates';

interface ArticlesListProps {
    posts: Update[];
    pagination?: {
        currentPage: number;
        totalPages: number;
        postsPerPage: number;
        totalPosts: number;
    };
}

export default function ArticlesList({ posts, pagination }: ArticlesListProps) {
    return (
        <Wrapper>
            <Holder>
                <PageTitle>Project Updates</PageTitle>

                {posts.map((post) => (
                    <ArticleEntry key={post.slug} post={post} />
                ))}

                {pagination && pagination.totalPages > 1 && (
                    <Pagination currentPage={pagination.currentPage} totalPages={pagination.totalPages} />
                )}

                <NewsletterSection variant="embedded" />
            </Holder>
        </Wrapper>
    );
}
