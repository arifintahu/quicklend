import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useStoredValue, writeStoredValue } from '../useStoredValue';

describe('useStoredValue', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        localStorage.clear();
    });

    it('reads null when nothing is stored, then follows writes', () => {
        const { result } = renderHook(() => useStoredValue('k1'));
        expect(result.current).toBeNull();
        act(() => writeStoredValue('k1', 'a'));
        expect(result.current).toBe('a');
        expect(localStorage.getItem('k1')).toBe('a');
    });

    it('keeps the value in memory when localStorage refuses the write', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('QuotaExceededError');
        });
        const { result } = renderHook(() => useStoredValue('k2'));
        act(() => writeStoredValue('k2', 'b'));
        expect(result.current).toBe('b');
    });

    it('follows changes made in another tab', () => {
        const { result } = renderHook(() => useStoredValue('k3'));
        act(() => {
            localStorage.setItem('k3', 'c');
            window.dispatchEvent(new StorageEvent('storage', { key: 'k3' }));
        });
        expect(result.current).toBe('c');
    });
});
