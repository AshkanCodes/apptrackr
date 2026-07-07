import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "@/test/test-utils";

import { ApplicationFormDialog } from "./application-form-dialog";

describe("ApplicationFormDialog (create)", () => {
  it("shows validation errors instead of submitting when required fields are blank", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    renderWithProviders(<ApplicationFormDialog mode="create" open onOpenChange={onOpenChange} />);

    await user.click(screen.getByRole("button", { name: /add application/i }));

    expect(await screen.findByText("Company is required")).toBeInTheDocument();
    expect(screen.getByText("Role is required")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("submits the create form and closes the dialog on success", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    renderWithProviders(<ApplicationFormDialog mode="create" open onOpenChange={onOpenChange} />);

    await user.type(screen.getByLabelText("Company"), "Globex");
    await user.type(screen.getByLabelText("Role"), "Staff Engineer");
    await user.click(screen.getByRole("button", { name: /add application/i }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
});
