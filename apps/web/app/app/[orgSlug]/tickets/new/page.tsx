"use client";

import { TICKET_PRIORITIES } from "@localfix/shared";
import type { TicketPriority } from "@localfix/shared";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { DevicePicker } from "@/components/tickets/device-picker";
import { PhotoUpload } from "@/components/tickets/photo-upload";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/errors";
import { confirmAttachment, createTicket, presignAttachment, uploadToPresignedUrl } from "@/lib/api/tickets";
import { useCurrentOrg } from "../../org-context";

const PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export default function NewTicketPage() {
  const router = useRouter();
  const org = useCurrentOrg();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [deviceId, setDeviceId] = useState<string | undefined>(undefined);
  const [priority, setPriority] = useState<TicketPriority>("medium");
  const [photo, setPhoto] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const ticket = await createTicket(org.id, {
        title,
        description: description.trim() ? description : undefined,
        deviceId,
        priority,
      });

      // Attachments are always ticket-scoped (the presign key is
      // tickets/{ticketId}/...), so the photo can only go up after the
      // ticket itself exists.
      if (photo) {
        const { uploadUrl, s3Key } = await presignAttachment(org.id, ticket.id, photo.name, photo.size);
        await uploadToPresignedUrl(uploadUrl, photo);
        await confirmAttachment(org.id, ticket.id, s3Key, photo.name);
      }

      router.push(`/app/${org.slug}/tickets/${ticket.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <Card>
        <CardHeader>
          <CardTitle>Report an issue</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="title">Title</Label>
              <Input id="title" required value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Device</Label>
              <DevicePicker orgId={org.id} value={deviceId} onChange={setDeviceId} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={(value) => setPriority(value as TicketPriority)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TICKET_PRIORITIES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {PRIORITY_LABELS[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Photo</Label>
              <PhotoUpload file={photo} onChange={setPhoto} />
            </div>
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Submitting..." : "Submit"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
