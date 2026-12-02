import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BookOpen } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { EmptyState, ErrorState } from './feedback';

describe('feedback components', () => {
  it('renders an empty state', () => {
    render(<EmptyState icon={BookOpen} title="No resources yet" description="Share your notes." />);
    expect(screen.getByText('No resources yet')).toBeInTheDocument();
    expect(screen.getByText('Share your notes.')).toBeInTheDocument();
  });

  it('shows the error and retries', async () => {
    const retry = vi.fn();
    render(<ErrorState error={new Error('Network down')} onRetry={retry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Network down');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
