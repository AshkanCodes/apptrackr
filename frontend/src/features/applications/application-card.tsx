import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { MoreVertical } from "lucide-react";
import { useEffect, useRef } from "react";
import { useNavigate } from "react-router";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { ApplicationRead } from "./schemas";

export function ApplicationCard({
  application,
  onRequestDelete,
}: {
  application: ApplicationRead;
  onRequestDelete: (application: ApplicationRead) => void;
}) {
  const navigate = useNavigate();
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: application.id,
  });

  // isDragging is already back to false by the time the click event fires
  // (pointerup ends the drag, then the browser dispatches click on the same
  // element) — so checking it directly in onClick can't distinguish a drag
  // from a plain click. This ref latches "a drag just happened" across that
  // gap and is cleared once the suppressed click has been handled.
  const wasDragging = useRef(false);
  useEffect(() => {
    if (isDragging) wasDragging.current = true;
  }, [isDragging]);

  const style = transform
    ? { transform: CSS.Translate.toString(transform), zIndex: 10 }
    : undefined;

  function handleClick() {
    if (wasDragging.current) {
      wasDragging.current = false;
      return;
    }
    navigate(`/applications/${application.id}`);
  }

  return (
    <Card
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={handleClick}
      className={`cursor-grab gap-2 py-3 active:cursor-grabbing ${isDragging ? "opacity-50" : ""}`}
    >
      <CardHeader className="px-3">
        <CardTitle className="text-sm leading-tight">{application.company}</CardTitle>
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="absolute top-2 right-2"
        >
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon" className="size-6">
                  <MoreVertical className="size-3.5" />
                </Button>
              }
            />
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                variant="destructive"
                onClick={() => onRequestDelete(application)}
              >
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-1.5 px-3 text-xs text-muted-foreground">
        <p className="truncate">{application.role_title}</p>
        {application.source && (
          <Badge variant="secondary" className="w-fit">
            {application.source}
          </Badge>
        )}
      </CardContent>
    </Card>
  );
}
