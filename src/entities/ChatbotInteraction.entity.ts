import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('INTERACCIONES_CHATBOT')
export class ChatbotInteraction {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  parentPhone!: string;

  @Column({ type: 'longtext' })
  messageReceived!: string;

  @Column({ type: 'longtext' })
  messageSent!: string;

  @Column({ nullable: true })
  resolvedIntent?: string; // 'check_attendance', 'report_justification', 'unknown'

  @CreateDateColumn()
  timestamp!: Date;
}
