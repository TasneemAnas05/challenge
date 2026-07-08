<?php

namespace App\Command;

use App\Entity\Client;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\SchemaTool;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

#[AsCommand(name: 'app:seed', description: 'Create schema and seed sample clients')]
class SeedCommand extends Command
{
    public function __construct(private EntityManagerInterface $em)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);

        $schemaTool = new SchemaTool($this->em);
        $classes = $this->em->getMetadataFactory()->getAllMetadata();
        $schemaTool->dropSchema($classes);
        $schemaTool->createSchema($classes);
        $io->text('Schema created.');

        $clients = [
            ['Alice Johnson', 'alice@example.com', 'Johnson LLC',    '123 Main St'],
            ['Bob Smith',     'bob@example.com',   'Smith & Co',     '456 Oak Ave'],
        ];

        foreach ($clients as [$name, $email, $company, $address]) {
            $client = new Client();
            $client->setName($name);
            $client->setEmail($email);
            $client->setCompany($company);
            $client->setAddress($address);
            $this->em->persist($client);
        }

        $this->em->flush();
        $io->success('Seeded 2 clients (IDs 1 and 2) — matches sample.csv');

        return Command::SUCCESS;
    }
}
