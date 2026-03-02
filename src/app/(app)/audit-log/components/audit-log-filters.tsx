'use client';

import { Search, Filter, User } from 'lucide-react';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface AuditLogFiltersProps {
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  actionFilter: string;
  setActionFilter: (value: string) => void;
  entityFilter: string;
  setEntityFilter: (value: string) => void;
  userFilter: string;
  setUserFilter: (value: string) => void;
  uniqueUsers: string[];
}

export function AuditLogFilters({
  searchTerm,
  setSearchTerm,
  actionFilter,
  setActionFilter,
  entityFilter,
  setEntityFilter,
  userFilter,
  setUserFilter,
  uniqueUsers,
}: AuditLogFiltersProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
      <div className="relative w-full md:w-[250px]">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input 
          placeholder="Search logs..." 
          className="pl-9 h-9 text-sm" 
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>
      <Select value={userFilter} onValueChange={setUserFilter}>
        <SelectTrigger className="h-9 w-full md:w-[140px] text-xs">
          <User className="mr-2 h-3 w-3" />
          <SelectValue placeholder="User" />
        </SelectTrigger>
        <SelectContent>
          {uniqueUsers.map(user => (
            <SelectItem key={user} value={user}>{user}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={actionFilter} onValueChange={setActionFilter}>
        <SelectTrigger className="h-9 w-full md:w-[120px] text-xs">
          <Filter className="mr-2 h-3 w-3" />
          <SelectValue placeholder="Action" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="All">All Actions</SelectItem>
          <SelectItem value="Create">Create</SelectItem>
          <SelectItem value="Update">Update</SelectItem>
          <SelectItem value="Delete">Delete</SelectItem>
          <SelectItem value="Restore">Restore</SelectItem>
        </SelectContent>
      </Select>
      <Select value={entityFilter} onValueChange={setEntityFilter}>
        <SelectTrigger className="h-9 w-full md:w-[140px] text-xs">
          <Filter className="mr-2 h-3 w-3" />
          <SelectValue placeholder="Entity Type" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="All">All Entities</SelectItem>
          <SelectItem value="Income">Income</SelectItem>
          <SelectItem value="Expense">Expense</SelectItem>
          <SelectItem value="Donor">Donor</SelectItem>
          <SelectItem value="Student">Student</SelectItem>
          <SelectItem value="BankTransaction">Bank Transaction</SelectItem>
          <SelectItem value="Liability">Liability</SelectItem>
          <SelectItem value="LiabilityPayment">Liability Payment</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
