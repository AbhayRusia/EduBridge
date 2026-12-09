import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../src/App';

describe('EduBridge End-to-End 6-Stage UI Workflow', () => {
  it('completes onboarding -> matching -> gap collection -> approval gate -> interview -> renewal', async () => {
    render(<App />);

    // Stage 1: Sample profile loaded by default (Aarav Sharma)
    expect(screen.getByDisplayValue('Aarav Sharma')).toBeInTheDocument();

    // Proceed to Stage 2
    fireEvent.click(
      screen.getByRole('button', { name: /Save Profile & Run Autonomous Matching/i })
    );

    await waitFor(() => {
      expect(screen.getByText(/Found \d+ Eligible Scholarships/i)).toBeInTheDocument();
    });

    // Proceed to Stage 3
    fireEvent.click(
      screen.getByRole('button', { name: /Collect Missing Scholarship-Specific Items/i })
    );
    expect(
      screen.getByText(/Only Collect Missing & Scholarship-Specific Items/i)
    ).toBeInTheDocument();

    // Quick-fill shared gap fields and AI-draft all essays
    fireEvent.click(
      screen.getByRole('button', { name: /Quick-Fill Shared Gap Fields & Docs/i })
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Draft All Essays with EduBridge AI/i })
    );

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Launch Autonomous Auto-Apply Agent/i })
      ).not.toBeDisabled();
    });

    // Proceed to Stage 4
    fireEvent.click(
      screen.getByRole('button', { name: /Launch Autonomous Auto-Apply Agent/i })
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Run Autonomous Auto-Apply Agent/i })
    );

    // Wait for preparation & Human Approval Gate
    await waitFor(
      () => {
        expect(screen.getByText(/Human Approval Gate Active/i)).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // Check declarations and approve all
    const checkboxes = screen.getAllByRole('checkbox', {
      name: /I have reviewed the mapped fields/i,
    });
    checkboxes.forEach((cb) => fireEvent.click(cb));

    fireEvent.click(
      screen.getByRole('button', { name: /Approve & Submit All Reviewed/i })
    );

    await waitFor(() => {
      expect(screen.getAllByText(/EB-2026-/i).length).toBeGreaterThanOrEqual(1);
    });

    // Proceed to Stage 5 Interview Hub
    fireEvent.click(
      screen.getByRole('button', { name: /Open Multi-Round Interview Prep Hub/i })
    );
    await waitFor(() => {
      expect(screen.getByText(/Interview Prep Hub/i)).toBeInTheDocument();
    });

    // Switch to Clarity MCQs tab and answer Q1
    fireEvent.click(screen.getByRole('tab', { name: /Clarity MCQs/i }));
    await waitFor(() => {
      expect(screen.getByText(/Test factual recall/i)).toBeInTheDocument();
    });

    // Mark Awarded -> Open Stage 6 Renewal Tracker
    const awardButtons = screen.getAllByRole('button', {
      name: /Mark Awarded → Renewal/i,
    });
    fireEvent.click(awardButtons[0]);

    await waitFor(() => {
      expect(
        screen.getByText(/Protect Your Award Across Every Academic Year/i)
      ).toBeInTheDocument();
    });

    // Advance timeline to trigger urgent/open renewal notification
    fireEvent.click(
      screen.getByRole('button', { name: /Simulate Next Academic Year/i })
    );
    expect(screen.getByText(/Upcoming Renewal Alert/i)).toBeInTheDocument();
  }, 15000);
});
