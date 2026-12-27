"use client";
import {useEffect} from "react";
import {usePathname} from "next/navigation";
import {trackProduct} from "./traffic-client";

export function GuideVisit() {
  const path=usePathname();
  useEffect(()=>{trackProduct("guide",false);},[path]);
  return null;
}
