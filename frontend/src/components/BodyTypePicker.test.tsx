import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BodyTypePicker } from './BodyTypePicker';

describe('BodyTypePicker', () => {
  it('marks the selected avatar and reports changes', async () => {
    const onChange = vi.fn();
    render(<BodyTypePicker value="female" onChange={onChange} />);
    expect(screen.getByRole('radio', { name: /female avatar/i })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: /^male avatar/i }));
    expect(onChange).toHaveBeenCalledWith('male');
  });
});
