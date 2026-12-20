import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import Pagination from './Pagination';

test('disables previous page and advances when next is selected', () => {
  const onChange = vi.fn();
  render(<Pagination page={1} pages={3} total={22} onChange={onChange} />);

  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(onChange).toHaveBeenCalledWith(2);
});
